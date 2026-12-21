import { HttpEventType } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { Subscription } from 'rxjs';
import type { RetailChain } from '../../models/catalog';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import {
  LeafletService,
  LeafletSettings,
  LeafletUploadResponse,
} from '../../services/leaflet-service';
import { StoreService } from '../../services/store-service';
import { translateError } from '../../shared/error-message';
import { LEAFLET_UPLOAD_ACCEPT, uploadFileProblem } from './leaflet-rules';

const CHAIN_LIMIT = 50;
const CHAIN_SEARCH_DEBOUNCE_MS = 300;

/**
 * Ruční nahrání letáku moderátorem (docs/letaky.md, „Moderace", krok 1) — PDF nebo obrázek do
 * `app.leaflet.max-file-mb`, řetězec lze zvolit předem (jinak ho odhadne model). Nahraný leták
 * čeká ve frontě, než ho zpracuje agent; stejný soubor (sha256) server pozná a vrátí existující.
 * Nahrává se veřejný leták obchodu, ne fotka od uživatele (docs/letaky.md, „AI a soukromí").
 */
@Component({
  selector: 'app-leaflet-upload',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
  ],
  templateUrl: './leaflet-upload.html',
  styleUrl: './leaflet-upload.css',
})
export class LeafletUpload implements OnInit {
  private readonly leafletService = inject(LeafletService);
  private readonly storeService = inject(StoreService);
  private readonly transloco = inject(TranslocoService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  readonly closed = output<void>();
  readonly uploaded = output<LeafletUploadResponse>();

  protected readonly accept = LEAFLET_UPLOAD_ACCEPT;
  protected readonly settings = signal<LeafletSettings | null>(null);
  protected readonly settingsState = signal<'loading' | 'ready' | 'error' | 'offline'>('loading');
  protected readonly file = signal<File | null>(null);
  protected readonly chainId = signal<string | null>(null);
  protected readonly chains = signal<RetailChain[]>([]);
  protected readonly chainSearching = signal(false);
  protected readonly uploading = signal(false);
  protected readonly progress = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly fileProblem = computed(() => {
    const file = this.file();
    const settings = this.settings();
    return file && settings ? uploadFileProblem(file, settings.maxFileMb) : null;
  });
  protected readonly canUpload = computed(
    () =>
      !!this.file() &&
      !!this.settings() &&
      this.fileProblem() === null &&
      !this.uploading() &&
      this.connectivity.online(),
  );

  private chainTimer?: ReturnType<typeof setTimeout>;
  private chainSubscription: Subscription | null = null;
  private uploadSubscription: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.chainTimer);
      this.chainSubscription?.unsubscribe();
      this.uploadSubscription?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.loadSettings();
    this.searchChains('');
  }

  /** Limit velikosti je z `leafletSettings` — bez něj nahrání nespustíme naslepo. */
  protected loadSettings(): void {
    this.settingsState.set('loading');
    this.leafletService.settings().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.settingsState.set('ready');
      },
      error: (err: unknown) => this.settingsState.set(isNetworkError(err) ? 'offline' : 'error'),
    });
  }

  protected onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
    this.error.set(null);
  }

  protected sizeText(bytes: number): string {
    return this.format.number(bytes / (1024 * 1024), 1);
  }

  protected onChainSearch(query: string): void {
    clearTimeout(this.chainTimer);
    this.chainTimer = setTimeout(() => this.searchChains(query), CHAIN_SEARCH_DEBOUNCE_MS);
  }

  private searchChains(query: string): void {
    this.chainSubscription?.unsubscribe();
    this.chainSearching.set(true);
    this.chainSubscription = this.storeService
      .chains(query.trim() || null, null, CHAIN_LIMIT)
      .subscribe({
        next: (chains) => {
          // Vybraný řetězec musí v nabídce zůstat, i když ho nové hledání nevrátí.
          const selected = this.chains().find((chain) => chain.id === this.chainId());
          this.chains.set(
            selected && !chains.some((chain) => chain.id === selected.id)
              ? [selected, ...chains]
              : chains,
          );
          this.chainSearching.set(false);
        },
        error: () => this.chainSearching.set(false),
      });
  }

  protected upload(): void {
    const file = this.file();
    if (!file || !this.canUpload()) return;
    this.uploading.set(true);
    this.progress.set(0);
    this.error.set(null);
    this.uploadSubscription = this.leafletService.upload(file, this.chainId()).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.progress.set(Math.round((event.loaded / event.total) * 100));
        } else if (event.type === HttpEventType.Response && event.body) {
          this.uploading.set(false);
          // Server posílá id jako číslo (Long), appka pracuje s id jako s textem.
          this.uploaded.emit({ ...event.body, id: String(event.body.id) });
        }
      },
      error: (err: unknown) => {
        this.uploading.set(false);
        this.progress.set(null);
        this.error.set(
          isNetworkError(err)
            ? this.transloco.translate('moderation.leaflets.uploadOffline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  protected close(): void {
    if (this.uploading()) this.uploadSubscription?.unsubscribe();
    this.closed.emit();
  }
}
