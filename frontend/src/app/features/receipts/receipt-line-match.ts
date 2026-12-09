import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { Subscription } from 'rxjs';
import {
  ExternalProductCandidate,
  ProductLookupResult,
  ProductSummary,
  ReceiptLine,
} from '../../models/catalog';
import { isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { ProductService } from '../../services/product-service';
import { ReceiptService } from '../../services/receipt-service';
import { classifyCodeQuery } from '../../shared/code-query';
import { translateError } from '../../shared/error-message';
import { BarcodeScanner } from '../product-form/barcode-scanner';
import { ProductThumb, usesExternalImageFallback } from '../../shared/product-thumb';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import { offCandidateLabel } from './off-candidate-label';

/** Stejný debounce jako našeptávač názvu v `product-form` a `price-entry-page`. */
const SEARCH_DEBOUNCE_MS = 300;

/** Výsledek hledání podle EANu — co o kódu ví katalog a Open Food Facts. */
interface CodeLookup {
  code: string;
  status: ProductLookupResult['status'];
  candidate: ExternalProductCandidate | null;
}

/**
 * Našeptávač zboží pro jeden řádek účtenky (`receiptLineSuggestions`) — bez dotazu hledá server
 * podle textu z účtenky v rozsahu obchodu (nejdřív známá označení, pak podobnost názvu), s
 * dotazem podle toho, co uživatel napíše. Výběr jen připraví řádek k potvrzení, cenu nezapíše.
 *
 * Dotaz, který je globální EAN (napsaný nebo naskenovaný), se místo textu hledá podle kódu
 * (`productLookupByCode` — katalog, pak Open Food Facts). Účtenka EAN nenese, zboží v ruce ano:
 * kód sjednotí to, co každý obchod tiskne jinak. Když kód katalog nezná, „Založit" ho propíše
 * do formuláře (`createNew` nese kód) a formulář si z OFF sám předvyplní zbytek.
 */
@Component({
  selector: 'app-receipt-line-match',
  imports: [
    FormsModule,
    TranslocoDirective,
    NzButtonModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    BarcodeScanner,
    ProductThumb,
    ReceiptItemTag,
  ],
  templateUrl: './receipt-line-match.html',
  styleUrl: './receipt-line-match.css',
})
export class ReceiptLineMatch {
  private readonly receiptService = inject(ReceiptService);
  private readonly productService = inject(ProductService);
  private readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);

  readonly line = input.required<ReceiptLine>();
  /** Založit nové zboží jde jen s potvrzeným obchodem (rozsah katalogu bezkódového zboží). */
  readonly canCreate = input(true);
  readonly busy = input(false);
  readonly picked = output<ProductSummary>();
  /** Založit nové zboží — s EANem z hledání, když ho katalog nezná, jinak `null`. */
  readonly createNew = output<string | null>();
  readonly closed = output<void>();

  protected readonly isReceiptItem = isReceiptItem;
  protected readonly query = signal('');
  protected readonly results = signal<ProductSummary[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error' | 'offline'>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  /** Výsledek posledního hledání podle EANu; `null` u hledání podle názvu. */
  protected readonly codeLookup = signal<CodeLookup | null>(null);
  /** Dotaz je etiketa z váhy v obchodě — podle ní hledat nejde (`classifyCodeQuery`). */
  protected readonly scaleCode = signal(false);
  /** Otevřený skener čárového kódu. */
  protected readonly scanning = signal(false);
  protected readonly showExternalImageNote = computed(() =>
    this.results().some((item) => usesExternalImageFallback(item)),
  );

  private timer?: ReturnType<typeof setTimeout>;
  private request: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.request?.unsubscribe();
    });
    // Hledá se znovu pro každý řádek, ne jen při vytvoření: průvodce „Doplnit nerozpoznané"
    // přepíná řádky v téže instanci a dotaz i výsledky předchozího řádku by jinak zůstaly
    // viditelné — výběr z nich by spároval už nový řádek s cizím zbožím.
    effect(() => {
      this.line().id;
      untracked(() => {
        this.query.set('');
        this.results.set([]);
        this.errorMessage.set(null);
        this.codeLookup.set(null);
        this.scaleCode.set(false);
        this.search();
      });
    });
  }

  protected onQueryChange(value: string): void {
    this.query.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.search(), SEARCH_DEBOUNCE_MS);
  }

  /** Naskenovaný kód jde rovnou do hledání, bez čekání na debounce. */
  protected onScanned(code: string): void {
    this.scanning.set(false);
    this.query.set(code);
    this.search();
  }

  /**
   * EAN pro formulář nového zboží — odvozený z AKTUÁLNÍHO dotazu, ne z posledního výsledku:
   * tlačítko „Založit" je aktivní i během lookupu a debounce, kdy výsledek ještě patří
   * k předchozímu dotazu (nebo žádný není). Kód se nepropíše jen tehdy, když lookup pro právě
   * tenhle kód potvrdil, že zboží v katalogu je (`EXISTING` se vybírá, ne zakládá). Než lookup
   * doběhne, kód se propíše — formulář si existující zboží zjistí sám a nabídne ho.
   */
  protected createCode(): string | null {
    const current = classifyCodeQuery(this.query());
    if (current.kind !== 'ean') return null;
    const lookup = this.codeLookup();
    return lookup?.code === current.code && lookup.status === 'EXISTING' ? null : current.code;
  }

  protected offLabel(candidate: ExternalProductCandidate): string {
    return offCandidateLabel(candidate, this.format, this.transloco);
  }

  protected search(): void {
    clearTimeout(this.timer);
    this.request?.unsubscribe();
    this.state.set('loading');
    this.codeLookup.set(null);
    this.scaleCode.set(false);
    const classified = classifyCodeQuery(this.query());
    if (classified.kind === 'ean') {
      this.searchByCode(classified.code);
      return;
    }
    if (classified.kind === 'scale') {
      this.results.set([]);
      this.scaleCode.set(true);
      this.state.set('ready');
      return;
    }
    const query = this.query().trim() || null;
    this.request = this.receiptService.lineSuggestions(this.line().id, query).subscribe({
      next: (products) => {
        this.results.set(products);
        this.state.set('ready');
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  private searchByCode(code: string): void {
    this.request = this.productService.lookupByCode(code).subscribe({
      next: (result) => {
        this.results.set(result.status === 'EXISTING' && result.product ? [result.product] : []);
        this.codeLookup.set({ code, status: result.status, candidate: result.candidate ?? null });
        this.state.set('ready');
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  private fail(err: unknown): void {
    if (isNetworkError(err)) {
      this.state.set('offline');
      return;
    }
    this.errorMessage.set(translateError(err, this.transloco));
    this.state.set('error');
  }
}
