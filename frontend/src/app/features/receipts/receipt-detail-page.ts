import { Location } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { Observable } from 'rxjs';
import { Product, ProductSummary, ReceiptDetail, ReceiptLine, Store } from '../../models/catalog';
import {
  QuantityUnit,
  ReceiptLineStatus,
  ReceiptProcessingStatus,
} from '../../models/generated/enums';
import { AuthService } from '../../services/auth-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { ReceiptService } from '../../services/receipt-service';
import { QUANTITY_UNIT_KEYS, RECEIPT_LINE_STATUS_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import {
  badgeFromNotices,
  highNotices,
  noticeAlertType,
  noticeToneClass,
  noticeToneIcon,
  receiptNoticeSummary,
} from '../../shared/notice-display';
import { ProductThumb, usesExternalImageFallback } from '../../shared/product-thumb';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import { StorePicker } from '../../shared/store-picker';
import { ExistingProductMatch, ProductForm } from '../product-form/product-form';
import { loginRedirect, requiresLogin } from './receipt-auth';
import { ReceiptImages } from './receipt-images';
import { ReceiptLineMatch } from './receipt-line-match';
import { ReceiptLineGroupHeader } from './receipt-line-group-header';
import { ReceiptLineNotices } from './receipt-line-notices';
import { offCandidateLabel } from './off-candidate-label';
import { ReceiptLinePanel } from './receipt-line-panel';
import {
  type PublishSummary,
  confirmBlocker,
  hasCurrencyMismatch,
  isCurrencyAssumed,
  defaultSelectedLineIds,
  groupedLines,
  guideQueue,
  isAwaitingProcessing,
  isLineGuess,
  isLineLocked,
  isLineNonProduct,
  isLinePriceMissing,
  isLineReceiptItemCandidate,
  isLineSelectable,
  isLineToVerify,
  isProcessingDeadEnd,
  type LineGroup,
  lineGtin,
  lineLabel,
  lineRawLabel,
  newProductName,
  lineSummary,
  matchSourceKey,
  nextInGuide,
  nextSelection,
  publishSummary,
  purchasedAtToDate,
  receiptStatusColor,
  receiptStatusKey,
  receiptListReturnParams,
  receiptStoreName,
  replaceLine,
  samePurchaseTime,
  selectLabelKey,
  skipReasonKey,
  sumCheck,
  unselectedGuessCount,
} from './receipt-status';
import { receiptStorePrefill } from './receipt-store-prefill';
import {
  hasDiscountLine,
  loyaltyCardKey,
  rememberLoyaltyCard,
  rememberedLoyaltyCard,
} from './receipt-loyalty-card';

/** Stejná perioda jako seznam (`receipts-page.ts`) — dokud stroj účtenku nezpracoval. */
const PENDING_POLL_MS = 30_000;

type PageState = 'loading' | 'ready' | 'notFound' | 'error' | 'offline';

/**
 * Detail účtenky — párování řádků se zbožím a hromadné zveřejnění cen (docs/datovy-model.md,
 * „Účtenky"). Obrázek vlevo, řádky vpravo, na úzkém displeji pod sebou a obrázek sbalený.
 *
 * Cenu nikdy nezapíše stroj ani samotné spárování — jen „Zveřejnit vybrané" (docs/ai.md,
 * „AI nikdy nerozhoduje"). Zveřejnit jde i nespárovaný řádek: cena se zapíše na „zboží
 * z účtenky", které jde později dopárovat (`publishUnmatched`). Zveřejnění potřebuje potvrzený
 * obchod a datum a čas nákupu, protože z nich vznikne `storeId` a `observedAt` každé ceny.
 */
@Component({
  selector: 'app-receipt-detail-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzIconModule,
    NzModalModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSpinModule,
    NzTagModule,
    NzTooltipModule,
    ProductForm,
    ProductThumb,
    ReceiptImages,
    ReceiptItemTag,
    ReceiptLineMatch,
    ReceiptLineGroupHeader,
    ReceiptLineNotices,
    ReceiptLinePanel,
    StorePicker,
  ],
  providers: [provideTranslocoScope('receipts')],
  templateUrl: './receipt-detail-page.html',
  styleUrl: './receipt-detail-page.css',
})
export class ReceiptDetailPage {
  private readonly receiptService = inject(ReceiptService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  private readonly receiptId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  /**
   * Filtr seznamu, ze kterého se na detail přišlo (stav navigace) — „Zpět na seznam" i návrat
   * po smazání ho zachovají. Po obnovení stránky už navigace stav nenese, zůstává v historii.
   */
  protected readonly listQueryParams = receiptListReturnParams(
    this.router.currentNavigation()?.extras.state ?? inject(Location).getState(),
  );

  protected readonly lineStatusKeys = RECEIPT_LINE_STATUS_KEYS;
  protected readonly matchSourceKey = matchSourceKey;
  protected readonly lineGtin = lineGtin;
  protected readonly lineLabel = lineLabel;
  protected readonly lineRawLabel = lineRawLabel;
  protected readonly newProductName = newProductName;
  protected readonly isGuess = isLineGuess;
  protected readonly statusKey = receiptStatusKey;
  protected readonly statusColor = receiptStatusColor;
  protected readonly isLocked = isLineLocked;
  protected readonly isSelectable = isLineSelectable;
  protected readonly isReceiptItemCandidate = isLineReceiptItemCandidate;
  protected readonly isNonProduct = isLineNonProduct;
  protected readonly isPriceMissing = isLinePriceMissing;
  protected readonly isToVerify = isLineToVerify;
  protected readonly isReceiptItem = isReceiptItem;
  /** Ikonka u miniatury řádku — z upozornění k tomuhle nákupu, ne z `product.noticeBadge`. */
  protected readonly lineBadge = badgeFromNotices;
  protected readonly noticeAlertType = noticeAlertType;
  protected readonly noticeToneClass = noticeToneClass;
  protected readonly noticeToneIcon = noticeToneIcon;
  protected readonly selectLabelKey = selectLabelKey;
  protected readonly skipReasonKey = skipReasonKey;

  protected readonly receipt = signal<ReceiptDetail | null>(null);
  protected readonly state = signal<PageState>('loading');
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly storeName = computed(() => {
    const receipt = this.receipt();
    return receipt ? receiptStoreName(receipt) : null;
  });
  /**
   * „Přidat nový obchod" se předvyplní z hlavičky účtenky, ať uživatel neopisuje. Z téže adresy
   * picker nabídne provozovny z OpenStreetMap — výběr jde přes formulář nového obchodu a na
   * účtenku se pak rovnou uloží stejně jako „+ Nový obchod" (`storeCreated` → `saveStore`).
   */
  protected readonly storePrefill = computed(() => {
    const receipt = this.receipt();
    return receipt ? receiptStorePrefill(receipt) : null;
  });
  /**
   * Účtenka bez obchodu i bez návrhu z katalogu, ale s přečteným názvem — nabídne se potvrzení
   * údajů z hlavičky (založí obchod). Mobilní protějšek: ReceiptDetailScreen.
   */
  protected readonly canConfirmRawStore = computed(() => {
    const receipt = this.receipt();
    return (
      receipt?.processingStatus === ReceiptProcessingStatus.Processed &&
      !receipt.store &&
      !receipt.suggestedStore &&
      !!this.storePrefill()?.name
    );
  });
  /** Vytištěná měna nesedí s obchodem — server by zveřejnění odmítl (RECEIPT_CURRENCY_MISMATCH). */
  protected readonly currencyMismatch = computed(() => {
    const receipt = this.receipt();
    return receipt != null && hasCurrencyMismatch(receipt);
  });
  protected readonly currencyAssumed = computed(() => {
    const receipt = this.receipt();
    return receipt != null && isCurrencyAssumed(receipt);
  });
  protected readonly awaiting = computed(() => {
    const receipt = this.receipt();
    return receipt != null && isAwaitingProcessing(receipt);
  });
  protected readonly deadEnd = computed(() => {
    const receipt = this.receipt();
    return receipt != null && isProcessingDeadEnd(receipt);
  });
  protected readonly summary = computed(() => lineSummary(this.receipt()?.lines ?? []));
  /** Kolik řádků má upozornění k tomuhle nákupu a nejzávažnější tón — banner nad řádky. */
  protected readonly noticeSummary = computed(() =>
    receiptNoticeSummary(this.receipt()?.lines ?? []),
  );
  /** „Nakoupeno s kartou obchodu" — jen u účtenky se slevou a známým obchodem. */
  protected readonly showLoyaltyCard = computed(() => {
    const receipt = this.receipt();
    return receipt?.store != null && hasDiscountLine(receipt.lines);
  });
  protected readonly savingLoyaltyCard = signal(false);
  protected readonly loyaltyCardError = signal<string | null>(null);
  /** Předvyplnění z prohlížeče se zkusí jen jednou za návštěvu stránky. */
  private loyaltyCardPrefilled = false;
  /** Kontrolní součet nesouhlasí nebo ho nešlo ověřit — upozornění a zvýraznění podezřelých řádků. */
  protected readonly sumWarning = computed(() => {
    const receipt = this.receipt();
    return receipt ? sumCheck(receipt) : null;
  });
  protected readonly showExternalImageNote = computed(() =>
    (this.receipt()?.lines ?? []).some(
      (line) => line.product != null && usesExternalImageFallback(line.product),
    ),
  );

  // --- výběr řádků k potvrzení
  protected readonly selected = signal<Set<string>>(new Set());
  protected readonly selectedCount = computed(
    () => (this.receipt()?.lines ?? []).filter((l) => this.selected().has(l.id)).length,
  );
  protected readonly blocker = computed(() => {
    const receipt = this.receipt();
    return receipt ? confirmBlocker(receipt, this.selectedCount()) : 'notProcessed';
  });
  /** Odhady ke kontrole, které se bez zaškrtnutí nezveřejní — připomínka u tlačítka. */
  protected readonly guessesLeft = computed(() =>
    unselectedGuessCount(this.receipt()?.lines ?? [], this.selected()),
  );

  // --- hlavička
  protected readonly editingStore = signal(false);
  protected readonly pendingStore = signal<Store | null>(null);
  protected readonly purchasedAtDraft = signal<Date | null>(null);
  protected readonly purchasedAtChanged = computed(
    () => !samePurchaseTime(this.purchasedAtDraft(), this.receipt()?.purchasedAt),
  );
  protected readonly savingHeader = signal(false);
  protected readonly headerError = signal<string | null>(null);

  // --- řádky
  protected readonly busyLineId = signal<string | null>(null);
  protected readonly lineErrors = signal<Record<string, string>>({});
  protected readonly matchingLineId = signal<string | null>(null);
  protected readonly createForLine = signal<ReceiptLine | null>(null);
  /** EAN z hledání u řádku pro formulář nového zboží (`openCreate`). */
  private readonly createCode = signal<string | null>(null);

  // --- skupiny a panel řádku (výchozí akce po kliknutí, krok průvodce)
  protected readonly groups = computed(() => groupedLines(this.receipt()?.lines ?? []));
  /**
   * Hotové a ignorované řádky jsou sbalené — zajímá to, co ještě potřebuje člověka. Výjimka je
   * skupina s řádkem staženým z prodeje (HIGH): ta je rozbalená sama, jinak by banner nad řádky
   * posílal hledat upozornění za „Hotovo (n)". Množina drží skupiny, které uživatel přepnul
   * proti výchozímu stavu.
   */
  protected readonly toggledGroups = signal<ReadonlySet<LineGroup>>(new Set());
  private readonly groupsWithHighNotice = computed(
    () =>
      new Set(
        this.groups()
          .filter((entry) => entry.lines.some((line) => highNotices(line.notices).length > 0))
          .map((entry) => entry.group),
      ),
  );
  protected readonly panelLineId = signal<string | null>(null);
  /** Panel ukazuje hledání zboží — u nespárovaného řádku hned, u návrhu po „Jiné zboží". */
  protected readonly panelSearching = signal(false);
  protected readonly guideActive = signal(false);
  private guide: string[] = [];
  protected readonly panelLine = computed(() => {
    const id = this.panelLineId();
    return id ? (this.receipt()?.lines.find((l) => l.id === id) ?? null) : null;
  });
  protected readonly guidePosition = computed(() => {
    const id = this.panelLineId();
    if (!this.guideActive() || !id) return null;
    return { index: this.guide.indexOf(id) + 1, total: this.guide.length };
  });
  protected readonly guideCount = computed(() => guideQueue(this.receipt()?.lines ?? []).length);

  // --- potvrzení a smazání
  protected readonly confirming = signal(false);
  protected readonly publishResult = signal<PublishSummary | null>(null);
  protected readonly confirmError = signal<string | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** Na úzkém displeji je obrázek sbalený, ať řádky nezačínají až pod pěti částmi účtenky. */
  protected readonly imagesExpanded = signal(false);

  private markedSeen = false;

  /** Formát pro `nz-date-picker` s časem — datum podle jazyka, čas vždy 24h bez sekund. */
  protected readonly dateTimeInputFormat = computed(() => `${this.format.dateInputFormat()} HH:mm`);
  protected readonly isFuture = (date: Date): boolean => date.getTime() > Date.now();

  constructor() {
    this.load();
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() !== 'ready') this.load();
    });
    const timer = setInterval(() => {
      if (this.awaiting() && this.connectivity.online() && document.visibilityState === 'visible') {
        this.load(true);
      }
    }, PENDING_POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected load(silent = false): void {
    // Stejně jako seznam: bez sítě požadavek skončí hned a stav určí až odpověď.
    if (!silent) this.state.set('loading');
    this.receiptService.receipt(this.receiptId).subscribe({
      next: (receipt) => {
        if (!receipt) {
          // Anonymní odpověď na prošlou session vypadá stejně jako cizí účtenka (null) —
          // rozhodne až to, jestli appka po pokusu o obnovu tokenu pořád přihlášená je.
          if (!this.auth.isLoggedIn()) {
            loginRedirect(this.router);
            return;
          }
          if (!silent) this.state.set('notFound');
          return;
        }
        this.applyReceipt(receipt, true);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        if (requiresLogin(err)) {
          loginRedirect(this.router);
          return;
        }
        if (silent) return;
        if (isNetworkError(err)) {
          this.state.set('offline');
          return;
        }
        this.errorMessage.set(translateError(err, this.transloco));
        this.state.set('error');
      },
    });
  }

  /** Nová verze účtenky ze serveru — zaškrtnutí se přepočítá, datum v editoru se srovná. */
  private applyReceipt(receipt: ReceiptDetail, resetDraft: boolean): void {
    const previous = this.receipt();
    this.selected.set(
      previous
        ? nextSelection(this.selected(), previous.lines, receipt.lines)
        : defaultSelectedLineIds(receipt.lines),
    );
    this.receipt.set(receipt);
    if (resetDraft || !previous) this.purchasedAtDraft.set(purchasedAtToDate(receipt.purchasedAt));
    this.markSeenOnce(receipt);
    this.prefillLoyaltyCard(receipt);
  }

  /**
   * Nevyplněnou kartu předvyplní poslední volba pro tenhle řetězec z prohlížeče — server se
   * o ní dozví až jako ano/ne u této účtenky, seznam karet uživatele nikam nejde.
   */
  private prefillLoyaltyCard(receipt: ReceiptDetail): void {
    if (this.loyaltyCardPrefilled || receipt.loyaltyCardUsed != null) return;
    if (!receipt.store || !hasDiscountLine(receipt.lines)) return;
    const remembered = rememberedLoyaltyCard(loyaltyCardKey(receipt.store));
    if (remembered === null) return;
    this.loyaltyCardPrefilled = true;
    this.saveLoyaltyCard(remembered, false);
  }

  protected onLoyaltyCardChange(used: boolean): void {
    this.saveLoyaltyCard(used, true);
  }

  private saveLoyaltyCard(used: boolean, remember: boolean): void {
    const receipt = this.receipt();
    // Během zveřejnění se volba nemění — server by ceny zapsal podle té, která tam zrovna je.
    if (!receipt || this.confirming() || this.savingLoyaltyCard()) return;
    this.savingLoyaltyCard.set(true);
    this.loyaltyCardError.set(null);
    this.receiptService.setLoyaltyCard(receipt.id, used).subscribe({
      next: (updated) => {
        this.savingLoyaltyCard.set(false);
        if (remember) rememberLoyaltyCard(loyaltyCardKey(updated.store), used);
        this.applyReceipt(updated, false);
      },
      error: (err: unknown) => {
        this.savingLoyaltyCard.set(false);
        this.loyaltyCardError.set(this.actionErrorMessage(err));
      },
    });
  }

  /**
   * „Viděno" až po zpracování — dřív by se novinka (hotové zpracování) zhasla ještě předtím,
   * než vznikla, a odznak by o hotové účtence nikdy neřekl.
   */
  private markSeenOnce(receipt: ReceiptDetail): void {
    if (this.markedSeen || isAwaitingProcessing(receipt)) return;
    this.markedSeen = true;
    this.receiptService.markSeen(receipt.id).subscribe({ error: () => (this.markedSeen = false) });
  }

  protected storeAddress(store: Store): string {
    return [store.street, store.city].filter(Boolean).join(', ');
  }

  /** Syrový text hlavičky, jak ho přečetl stroj — nápověda, který obchod to byl. */
  protected rawHeader(receipt: ReceiptDetail): string {
    const ico = receipt.storeIcoRaw
      ? this.transloco.translate('receipts.header.rawIco', { ico: receipt.storeIcoRaw })
      : null;
    return [receipt.storeNameRaw, receipt.storeAddressRaw, ico].filter(Boolean).join(' · ');
  }

  // --- výběr

  protected toggle(lineId: string, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (checked) next.add(lineId);
      else next.delete(lineId);
      return next;
    });
  }

  // --- hlavička

  protected confirmSuggestedStore(): void {
    const store = this.receipt()?.suggestedStore;
    if (store) this.saveHeader(store.id, null);
  }

  protected startStoreEdit(): void {
    this.pendingStore.set(null);
    this.editingStore.set(true);
  }

  protected saveStore(): void {
    const store = this.pendingStore();
    if (store) this.saveHeader(store.id, null);
  }

  protected savePurchasedAt(): void {
    const date = this.purchasedAtDraft();
    if (date) this.saveHeader(null, date.toISOString());
  }

  private saveHeader(storeId: string | null, purchasedAt: string | null): void {
    const receipt = this.receipt();
    if (!receipt) return;
    this.savingHeader.set(true);
    this.headerError.set(null);
    this.receiptService.updateHeader(receipt.id, storeId, purchasedAt).subscribe({
      next: (updated) => {
        this.savingHeader.set(false);
        this.editingStore.set(false);
        this.pendingStore.set(null);
        this.applyReceipt(updated, purchasedAt !== null);
      },
      error: (err: unknown) => {
        this.savingHeader.set(false);
        this.headerError.set(this.actionErrorMessage(err));
      },
    });
  }

  // --- řádky

  protected quantityText(line: ReceiptLine): string {
    const receipt = this.receipt();
    const unit = this.transloco.translate(QUANTITY_UNIT_KEYS[line.quantityUnit]);
    const price =
      line.unitPrice != null
        ? this.format.receiptMoney(line.unitPrice, receipt?.currency, receipt?.conversion)
        : null;
    const quantity = line.quantity != null ? this.format.number(line.quantity, 4) : null;
    // U váhového zboží je jednotková cena za kg/l, ne zaplacená částka (docs/datovy-model.md).
    const weighed = line.quantityUnit !== QuantityUnit.Pcs;
    if (quantity && price) {
      return this.transloco.translate(
        weighed ? 'receipts.line.quantityWeighed' : 'receipts.line.quantityPieces',
        { quantity, unit, price },
      );
    }
    if (price) {
      return weighed
        ? this.transloco.translate('receipts.line.pricePerUnit', { price, unit })
        : price;
    }
    return quantity ? `${quantity} ${unit}` : '';
  }

  protected offLabel(candidate: NonNullable<ReceiptLine['offCandidate']>): string {
    return offCandidateLabel(candidate, this.format, this.transloco);
  }

  protected lineColor(line: ReceiptLine): string {
    switch (line.status) {
      case ReceiptLineStatus.Suggested:
        return 'processing';
      case ReceiptLineStatus.Matched:
        return 'success';
      default:
        return 'default';
    }
  }

  protected isCollapsible(group: LineGroup): boolean {
    return group === 'done' || group === 'ignored';
  }

  protected isExpanded(group: LineGroup): boolean {
    if (!this.isCollapsible(group)) return true;
    const toggled = this.toggledGroups().has(group);
    return this.groupsWithHighNotice().has(group) ? !toggled : toggled;
  }

  protected toggleGroup(group: LineGroup): void {
    this.toggledGroups.update((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }

  /**
   * Klik na řádek = výchozí akce: panel s tím, co řádek potřebuje. Klik na tlačítko, odkaz
   * nebo zaškrtávátko uvnitř řádku dělá dál svou vlastní věc.
   */
  protected onLineClick(line: ReceiptLine, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, label, input, app-receipt-line-match')) return;
    if (this.isLocked(line)) return;
    this.guideActive.set(false);
    this.showInPanel(line);
  }

  protected startGuide(): void {
    const lines = this.receipt()?.lines ?? [];
    this.guide = guideQueue(lines);
    this.guideActive.set(true);
    const first = nextInGuide(this.guide, null, lines);
    const line = lines.find((l) => l.id === first);
    if (line) this.showInPanel(line);
    else this.closePanel();
  }

  private showInPanel(line: ReceiptLine): void {
    this.clearLineError(line.id);
    this.matchingLineId.set(null);
    this.panelLineId.set(line.id);
    this.panelSearching.set(line.status === ReceiptLineStatus.Unmatched);
  }

  protected closePanel(): void {
    this.panelLineId.set(null);
    this.guideActive.set(false);
  }

  /** Další krok průvodce (mimo průvodce zavře panel); aktuální řádek se přeskočí podle fronty. */
  protected advance(): void {
    if (!this.guideActive()) {
      this.closePanel();
      return;
    }
    const lines = this.receipt()?.lines ?? [];
    const next = nextInGuide(this.guide, this.panelLineId(), lines);
    const line = lines.find((l) => l.id === next);
    if (line) this.showInPanel(line);
    else this.closePanel();
  }

  /** „Ano, je to ono" — návrh se zaškrtne k potvrzení. */
  protected acceptSuggestion(line: ReceiptLine): void {
    this.toggle(line.id, true);
    this.advance();
  }

  /**
   * Posun z panelu až po uložení akce — při výpadku sítě nebo chybě serveru panel zůstane na
   * řádku a chybu ukáže u něj, ať jde akci hned zopakovat (offline v obchodě, docs/design.md).
   * Uživatel mezitím mohl panel přepnout jinam; pak se nic neposouvá.
   */
  private advanceAfter(line: ReceiptLine): () => void {
    return () => {
      if (this.panelLineId() === line.id) this.advance();
    };
  }

  protected panelPick(line: ReceiptLine, product: ProductSummary): void {
    this.runLineAction(
      line,
      this.receiptService.matchLine(line.id, product.id),
      this.advanceAfter(line),
    );
  }

  protected panelIgnore(line: ReceiptLine): void {
    this.runLineAction(line, this.receiptService.ignoreLine(line.id), this.advanceAfter(line));
  }

  protected panelRestore(line: ReceiptLine): void {
    this.runLineAction(line, this.receiptService.unmatchLine(line.id), this.advanceAfter(line));
  }

  protected openMatch(line: ReceiptLine): void {
    this.clearLineError(line.id);
    this.matchingLineId.set(this.matchingLineId() === line.id ? null : line.id);
  }

  protected pickProduct(line: ReceiptLine, product: ProductSummary): void {
    this.runLineAction(line, this.receiptService.matchLine(line.id, product.id), () =>
      this.matchingLineId.set(null),
    );
  }

  protected ignore(line: ReceiptLine): void {
    this.runLineAction(line, this.receiptService.ignoreLine(line.id));
  }

  protected unmatch(line: ReceiptLine): void {
    this.runLineAction(line, this.receiptService.unmatchLine(line.id));
  }

  /**
   * @param code EAN zadaný nebo naskenovaný v hledání u řádku (`app-receipt-line-match`) —
   *   účtenka ho nenese, takže má přednost před kódem z řádku.
   */
  protected openCreate(line: ReceiptLine, code: string | null = null): void {
    this.matchingLineId.set(null);
    this.createCode.set(code);
    this.createForLine.set(line);
  }

  /** Kód pro formulář nového zboží: z hledání, jinak globální EAN z řádku účtenky. */
  protected createGtin(line: ReceiptLine): string | null {
    return this.createCode() ?? lineGtin(line);
  }

  /** Právě založené zboží — spárovat s příznakem `newProduct` (zdroj NEW_PRODUCT). */
  protected onProductCreated(line: ReceiptLine, product: Product): void {
    this.createForLine.set(null);
    this.runLineAction(
      line,
      this.receiptService.matchLine(line.id, product.id, true),
      this.advanceAfter(line),
    );
  }

  /** Formulář místo založení nabídl existující zboží a uživatel ho vybral. */
  protected onExistingMatched(line: ReceiptLine, match: ExistingProductMatch): void {
    this.createForLine.set(null);
    this.runLineAction(
      line,
      this.receiptService.matchLine(line.id, match.product.id),
      this.advanceAfter(line),
    );
  }

  private runLineAction(
    line: ReceiptLine,
    action: Observable<ReceiptLine>,
    onSuccess?: () => void,
  ): void {
    this.busyLineId.set(line.id);
    this.clearLineError(line.id);
    this.publishResult.set(null);
    action.subscribe({
      next: (updated) => {
        this.busyLineId.set(null);
        const receipt = this.receipt();
        if (receipt) this.applyReceipt(replaceLine(receipt, updated), false);
        onSuccess?.();
      },
      error: (err: unknown) => {
        this.busyLineId.set(null);
        this.lineErrors.update((errors) => ({
          ...errors,
          [line.id]: this.actionErrorMessage(err),
        }));
      },
    });
  }

  private clearLineError(lineId: string): void {
    this.lineErrors.update((errors) => {
      const { [lineId]: _removed, ...rest } = errors;
      return rest;
    });
  }

  // --- zveřejnění

  protected confirm(): void {
    const receipt = this.receipt();
    // Rozpracovaná volba karty určuje druh zapsaných cen — potvrdit dřív by zapsalo ceny podle
    // staré volby a ty už pak nic nepřepíše.
    if (!receipt || this.blocker() !== null || this.confirming() || this.savingLoyaltyCard())
      return;
    const lineIds = receipt.lines.filter((l) => this.selected().has(l.id)).map((l) => l.id);
    this.confirming.set(true);
    this.confirmError.set(null);
    this.publishResult.set(null);
    this.receiptService.confirmLines(receipt.id, lineIds, true).subscribe({
      next: (result) => {
        this.confirming.set(false);
        this.publishResult.set(publishSummary(lineIds, result));
        this.applyReceipt(result.receipt, false);
        // Přeskočený řádek potřebuje člověka (cena chybí, strop zboží z účtenek) — zaškrtnutý
        // by se při dalším „Zveřejnit vybrané" jen znovu přeskočil.
        const skipped = new Set(result.skipped.map((line) => line.id));
        if (skipped.size > 0) {
          this.selected.update((current) => new Set([...current].filter((id) => !skipped.has(id))));
        }
        this.receiptService.refreshSummary();
      },
      error: (err: unknown) => {
        this.confirming.set(false);
        this.confirmError.set(this.actionErrorMessage(err));
      },
    });
  }

  // --- smazání

  protected deleteReceipt(): void {
    const receipt = this.receipt();
    if (!receipt) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.receiptService.delete(receipt.id).subscribe({
      next: () => void this.router.navigate(['/receipts'], { queryParams: this.listQueryParams }),
      error: (err: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(this.actionErrorMessage(err));
      },
    });
  }

  /** Chyba akce: výpadek sítě je offline stav (akce se neuložila), ne „něco se pokazilo". */
  private actionErrorMessage(err: unknown): string {
    if (requiresLogin(err)) {
      loginRedirect(this.router);
      return this.transloco.translate('errors.RECEIPT_REQUIRES_LOGIN');
    }
    if (isNetworkError(err)) return this.transloco.translate('receipts.offlineAction');
    return translateError(err, this.transloco);
  }
}
