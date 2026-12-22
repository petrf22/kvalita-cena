import { HttpEventType } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { Subscription } from 'rxjs';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { CountryService } from '../../services/country-service';
import { FormatService } from '../../services/format-service';
import {
  LeafletService,
  LeafletSettings,
  LeafletUploadResponse,
} from '../../services/leaflet-service';
import { ChainChoice, ChainSelect } from '../../shared/chain-select';
import { translateError } from '../../shared/error-message';
import { LEAFLET_UPLOAD_ACCEPT, uploadFileProblem } from './leaflet-rules';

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
    ChainSelect,
    NzSpinModule,
  ],
  templateUrl: './leaflet-upload.html',
  styleUrl: './leaflet-upload.css',
})
export class LeafletUpload implements OnInit {
  private readonly leafletService = inject(LeafletService);
  private readonly transloco = inject(TranslocoService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  readonly closed = output<void>();
  readonly uploaded = output<LeafletUploadResponse>();

  protected readonly accept = LEAFLET_UPLOAD_ACCEPT;
  protected readonly settings = signal<LeafletSettings | null>(null);
  protected readonly settingsState = signal<'loading' | 'ready' | 'error' | 'offline'>('loading');
  protected readonly file = signal<File | null>(null);
  protected readonly chain = signal<ChainChoice | null>(null);
  /** Země z výběru řetězce — posílá se i bez něj, agent v ní řetězec hledá. */
  protected readonly country = signal(inject(CountryService).country());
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

  private uploadSubscription: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.uploadSubscription?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.loadSettings();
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

  protected upload(): void {
    const file = this.file();
    if (!file || !this.canUpload()) return;
    this.uploading.set(true);
    this.progress.set(0);
    this.error.set(null);
    this.uploadSubscription = this.leafletService
      .upload(file, this.chain()?.id ?? null, this.country())
      .subscribe({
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
