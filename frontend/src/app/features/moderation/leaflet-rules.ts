import type { ChainChoice } from '../../shared/chain-select';
import type {
  LeafletBbox,
  LeafletDetail,
  LeafletItem,
  LeafletItemInput,
  LeafletPageImage,
  LeafletProduct,
} from '../../models/catalog';
import {
  ErrorCode,
  LeafletItemStatus,
  LeafletStatus,
  NetContentUom,
  PriceKind,
  ProductScope,
  QuantityBasis,
} from '../../models/generated/enums';
import { GraphQlAppError } from '../../services/graphql-service';

/**
 * Čistá logika moderace akčních letáků (docs/letaky.md, „Moderace") — koncept položky a jeho
 * převod na `LeafletItemInput`, co brání uložení a schválení, hromadné schválení a geometrie
 * výřezu nad stránkou. Bez Angularu, ať jde testovat samostatně (`leaflet-rules.spec.ts`).
 */

/** Druhy ceny, které leták ohlašuje — `REGULAR` ani `CLEARANCE` ne (docs/letaky.md). */
export const LEAFLET_PRICE_KINDS: readonly PriceKind[] = [
  PriceKind.Promo,
  PriceKind.ClubCard,
  PriceKind.Multibuy,
];

/** Jednotky gramáže nabízené u položky — stejné jako ve formuláři zboží, bez `PCS`. */
export type LeafletUom = 'G' | 'KG' | 'ML' | 'L';
export const LEAFLET_UOM_CHOICES: readonly LeafletUom[] = ['G', 'KG', 'ML', 'L'];

/** Filtr seznamu letáků; `ALL` = bez stavu. Výchozí jsou rozpoznané letáky čekající na kontrolu. */
export type LeafletListFilter = LeafletStatus | 'ALL';
export const LEAFLET_LIST_FILTERS: readonly LeafletListFilter[] = [
  LeafletStatus.Recognized,
  LeafletStatus.Queued,
  LeafletStatus.Processing,
  LeafletStatus.Failed,
  LeafletStatus.Approved,
  LeafletStatus.Rejected,
  'ALL',
];

/** Filtr položek v detailu; `ALL` = všechny. */
export type LeafletItemFilter = LeafletItemStatus | 'ALL';
export const LEAFLET_ITEM_FILTERS: readonly LeafletItemFilter[] = [
  'ALL',
  LeafletItemStatus.Pending,
  LeafletItemStatus.Approved,
  LeafletItemStatus.Skipped,
];

// Hranice ze serveru (LeafletModerationService.apply) — klient je hlídá jen kvůli včasné odezvě.
const MAX_AMOUNT = 99_999_999.99;
const MAX_NET_CONTENT = 1_000_000;
export const MULTIBUY_MIN_QTY = 2;
export const MULTIBUY_MAX_QTY = 99;
/** Délky textových polí, které server ořízne (`trimTo`). */
export const LEAFLET_NAME_MAX = 200;
export const LEAFLET_BRAND_MAX = 120;
export const LEAFLET_TITLE_MAX = 200;
export const LEAFLET_REASON_MAX = 500;

/** Upravovat jde jen rozpoznaný leták; ostatní stavy jsou jen pro čtení. */
export function isLeafletEditable(status: LeafletStatus): boolean {
  return status === LeafletStatus.Recognized;
}

/** Znovu rozpoznat jde selhaný nebo rozpoznaný leták (úpravy se zahodí). */
export function canRequeueLeaflet(status: LeafletStatus): boolean {
  return status === LeafletStatus.Failed || status === LeafletStatus.Recognized;
}

/** Zamítnout jde leták, který ještě není rozhodnutý (`LeafletModerationService.reject`). */
export function canRejectLeaflet(status: LeafletStatus): boolean {
  return (
    status === LeafletStatus.Recognized ||
    status === LeafletStatus.Failed ||
    status === LeafletStatus.Queued
  );
}

/** Leták čeká na agenta — detail nabídne obnovení, položky ještě nejsou. */
export function isLeafletWaiting(status: LeafletStatus): boolean {
  return status === LeafletStatus.Queued || status === LeafletStatus.Processing;
}

// --- koncept položky

/**
 * Rozpracovaná položka ve formuláři. Gramáž je VŽDY dvojice jednotka + hodnota
 * (`.claude/rules/formular-zbozi.md`); váhové zboží gramáž nemá vůbec. `product` drží celé
 * zvolené zboží kvůli zobrazení, na server jde jen jeho id.
 */
export interface LeafletItemDraft {
  name: string;
  brand: string;
  variableWeight: boolean;
  /** Jen u váhového zboží: cena za kg, nebo za litr (gramáž váhové zboží nemá). */
  quantityBasis: LeafletQuantityBasis;
  netContentUom: LeafletUom | null;
  netContentValue: number | null;
  priceKind: PriceKind;
  priceAmount: number | null;
  regularPrice: number | null;
  multibuyQty: number | null;
  multibuyTotal: number | null;
  /** Položka platí jinak než celý leták — jinak se platnost položky neposílá. */
  ownValidity: boolean;
  validFrom: string | null;
  validTo: string | null;
  product: LeafletProduct | null;
  /** „Nové zboží" — při schválení letáku se založí bezkódové zboží řetězce. */
  createProduct: boolean;
  categoryId: string | null;
}

export type LeafletQuantityBasis = typeof QuantityBasis.PerKg | typeof QuantityBasis.PerL;

function asUom(uom: NetContentUom | null): LeafletUom | null {
  return uom && (LEAFLET_UOM_CHOICES as readonly string[]).includes(uom)
    ? (uom as LeafletUom)
    : null;
}

function asLeafletPriceKind(kind: PriceKind): PriceKind {
  return LEAFLET_PRICE_KINDS.includes(kind) ? kind : PriceKind.Promo;
}

export function draftFromItem(item: LeafletItem): LeafletItemDraft {
  const uom = asUom(item.netContentUom);
  return {
    name: item.name ?? '',
    brand: item.brand ?? '',
    variableWeight: item.variableWeight,
    quantityBasis:
      item.quantityBasis === QuantityBasis.PerL ? QuantityBasis.PerL : QuantityBasis.PerKg,
    // Rozpojená dvojice z modelu (číslo bez jednotky) se nebere — formulář ji ukáže prázdnou.
    netContentUom: uom && item.netContentValue != null ? uom : null,
    netContentValue: uom && item.netContentValue != null ? item.netContentValue : null,
    priceKind: asLeafletPriceKind(item.priceKind),
    priceAmount: item.priceAmount,
    regularPrice: item.regularPrice,
    multibuyQty: item.multibuyQty,
    multibuyTotal: item.multibuyTotal,
    ownValidity: item.validFrom != null || item.validTo != null,
    validFrom: item.validFrom,
    validTo: item.validTo,
    product: item.product,
    createProduct: item.product == null && item.createProduct,
    categoryId: item.category?.id ?? null,
  };
}

/** Ručně přidaná položka — model ji nerozpoznal, moderátor ji vyplní celou. */
export function emptyItemDraft(): LeafletItemDraft {
  return {
    name: '',
    brand: '',
    variableWeight: false,
    quantityBasis: QuantityBasis.PerKg,
    netContentUom: null,
    netContentValue: null,
    priceKind: PriceKind.Promo,
    priceAmount: null,
    regularPrice: null,
    multibuyQty: null,
    multibuyTotal: null,
    ownValidity: false,
    validFrom: null,
    validTo: null,
    product: null,
    createProduct: true,
    categoryId: null,
  };
}

/** Kde položka na letáku leží — u úpravy se posílá beze změny, u nové aktuální stránka. */
export interface LeafletItemPlacement {
  pageNo: number;
  bbox: LeafletBbox | null;
}

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * `LeafletItemInput` ze konceptu — server bere VŠECHNA pole (`updateLeafletItem` nic
 * nedoplňuje ze starého stavu), proto se posílají i nezměněná.
 *
 * - Gramáž jde jen jako celá dvojice; váhové zboží ji neposílá vůbec (`NetContentCalculator`
 *   ji u něj stejně ignoruje), poloviční dvojice by server odmítl. Váhové zboží místo ní nese
 *   základ ceny `quantityBasis` (za kg / za l), u ostatního se neposílá.
 * - Množstevní sleva nese počet kusů a cenu za všechny; u ostatních druhů se obojí vynuluje.
 *   `priceAmount` se posílá vždy, ať se po přepnutí druhu zpátky neztratí.
 * - Zvolené zboží má přednost před „Nové zboží"; kategorie má smysl jen u nového zboží.
 */
export function buildLeafletItemInput(
  draft: LeafletItemDraft,
  placement: LeafletItemPlacement,
): LeafletItemInput {
  const hasNetContent =
    !draft.variableWeight && draft.netContentUom != null && draft.netContentValue != null;
  const multibuy = draft.priceKind === PriceKind.Multibuy;
  const productId = draft.product?.id ?? null;
  const createProduct = productId == null && draft.createProduct;
  return {
    name: trimmedOrNull(draft.name),
    brand: trimmedOrNull(draft.brand),
    variableWeight: draft.variableWeight,
    quantityBasis: draft.variableWeight ? draft.quantityBasis : null,
    netContentValue: hasNetContent ? draft.netContentValue : null,
    netContentUom: hasNetContent ? draft.netContentUom : null,
    priceAmount: draft.priceAmount,
    regularPrice: draft.regularPrice,
    priceKind: draft.priceKind,
    multibuyQty: multibuy ? draft.multibuyQty : null,
    multibuyTotal: multibuy ? draft.multibuyTotal : null,
    validFrom: draft.ownValidity ? draft.validFrom : null,
    validTo: draft.ownValidity ? draft.validTo : null,
    productId,
    createProduct,
    categoryId: createProduct ? draft.categoryId : null,
    pageNo: placement.pageNo,
    bbox: placement.bbox
      ? { x: placement.bbox.x, y: placement.bbox.y, w: placement.bbox.w, h: placement.bbox.h }
      : null,
  };
}

/** Porovnatelný otisk konceptu — to, co by se poslalo na server (bez umístění). */
export function draftFingerprint(draft: LeafletItemDraft): string {
  const input = buildLeafletItemInput(draft, { pageNo: 0, bbox: null });
  return JSON.stringify({ ...input, pageNo: undefined, bbox: undefined });
}

/** Má koncept změny proti uložené položce? Nová položka (bez `item`) je rozpracovaná vždy. */
export function isDraftDirty(draft: LeafletItemDraft, item: LeafletItem | null): boolean {
  if (!item) return true;
  return draftFingerprint(draft) !== draftFingerprint(draftFromItem(item));
}

/**
 * Co chybí nebo nesedí. První čtyři brání uložení (server by je odmítl s
 * `LEAFLET_ITEM_INCOMPLETE`), zbylé jen schválení položky.
 */
export type LeafletItemProblem =
  'netContent' | 'multibuy' | 'amount' | 'validity' | 'price' | 'product' | 'name';

function invalidAmount(value: number | null): boolean {
  return value != null && (!(value > 0) || value > MAX_AMOUNT);
}

export function itemSaveProblems(draft: LeafletItemDraft): LeafletItemProblem[] {
  const problems: LeafletItemProblem[] = [];
  if (!draft.variableWeight && draft.netContentUom != null) {
    const value = draft.netContentValue;
    if (value == null || !(value > 0) || value > MAX_NET_CONTENT) problems.push('netContent');
  }
  if (draft.priceKind === PriceKind.Multibuy) {
    const qty = draft.multibuyQty;
    const qtyOk =
      qty != null && Number.isInteger(qty) && qty >= MULTIBUY_MIN_QTY && qty <= MULTIBUY_MAX_QTY;
    if (!qtyOk || draft.multibuyTotal == null) problems.push('multibuy');
  }
  if (
    invalidAmount(draft.priceAmount) ||
    invalidAmount(draft.regularPrice) ||
    (draft.priceKind === PriceKind.Multibuy && invalidAmount(draft.multibuyTotal))
  ) {
    problems.push('amount');
  }
  if (
    draft.ownValidity &&
    draft.validFrom != null &&
    draft.validTo != null &&
    draft.validFrom > draft.validTo
  ) {
    problems.push('validity');
  }
  return problems;
}

/** Totéž, co kontroluje `LeafletApprovalService` u schválené položky, plus to, co brání uložení. */
export function itemApproveProblems(draft: LeafletItemDraft): LeafletItemProblem[] {
  const problems = itemSaveProblems(draft);
  if (draft.priceKind !== PriceKind.Multibuy && draft.priceAmount == null) problems.push('price');
  if (draft.product == null && !draft.createProduct) problems.push('product');
  if (draft.product == null && draft.createProduct && draft.name.trim() === '') {
    problems.push('name');
  }
  return problems;
}

/**
 * Hromadné schválení „s jistotou ≥ práh" (`leafletSettings.bulkApproveMinConfidence`,
 * docs/letaky.md). Bere jen nerozhodnuté položky s jistotou modelu nad prahem a vynechá ty bez
 * zvoleného zboží i bez „Nové zboží" — rozhodnutí o zboží za moderátora nikdo neudělá.
 * Navíc vynechá položky, které by schválení letáku stejně odmítlo (chybí cena, nové zboží bez
 * názvu), a položky s neuloženými změnami — schválila by se jejich stará verze.
 */
export function bulkApprovableIds(
  items: readonly LeafletItem[],
  minConfidence: number,
  dirtyIds: ReadonlySet<string> = new Set(),
): string[] {
  return items
    .filter(
      (item) =>
        item.status === LeafletItemStatus.Pending &&
        item.confidence != null &&
        item.confidence >= minConfidence &&
        !dirtyIds.has(item.id) &&
        itemApproveProblems(draftFromItem(item)).length === 0,
    )
    .map((item) => item.id);
}

export interface LeafletItemCounts {
  total: number;
  pending: number;
  approved: number;
  skipped: number;
}

export function itemCounts(items: readonly LeafletItem[]): LeafletItemCounts {
  const counts = { total: items.length, pending: 0, approved: 0, skipped: 0 };
  for (const item of items) {
    if (item.status === LeafletItemStatus.Pending) counts.pending += 1;
    else if (item.status === LeafletItemStatus.Approved) counts.approved += 1;
    else counts.skipped += 1;
  }
  return counts;
}

/** Jistota modelu vizuálně: nad prahem hromadného schválení, nad polovinou, pod ní. */
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export function confidenceLevel(confidence: number, threshold: number): ConfidenceLevel {
  if (confidence >= threshold) return 'high';
  return confidence >= 0.5 ? 'medium' : 'low';
}

// --- hlavička a schválení letáku

export interface LeafletHeaderDraft {
  chain: ChainChoice | null;
  title: string;
  validFrom: string | null;
  validTo: string | null;
}

export function headerDraftFromLeaflet(leaflet: LeafletDetail): LeafletHeaderDraft {
  return {
    chain: leaflet.chain
      ? { id: leaflet.chain.id, name: leaflet.chain.name, country: leaflet.chain.country }
      : null,
    title: leaflet.title ?? '',
    validFrom: leaflet.validFrom,
    validTo: leaflet.validTo,
  };
}

export function buildHeaderInput(draft: LeafletHeaderDraft) {
  return {
    chainId: draft.chain?.id ?? null,
    title: trimmedOrNull(draft.title),
    validFrom: draft.validFrom,
    validTo: draft.validTo,
  };
}

export function isHeaderDirty(draft: LeafletHeaderDraft, leaflet: LeafletDetail): boolean {
  return (
    JSON.stringify(buildHeaderInput(draft)) !==
    JSON.stringify(buildHeaderInput(headerDraftFromLeaflet(leaflet)))
  );
}

/** Platnost od po platnosti do — server by hlavičku odmítl (`LEAFLET_HEADER_INCOMPLETE`). */
export function headerValidityReversed(draft: LeafletHeaderDraft): boolean {
  return draft.validFrom != null && draft.validTo != null && draft.validFrom > draft.validTo;
}

export type LeafletApproveProblem =
  | { key: 'chain' }
  | { key: 'validity' }
  | { key: 'expired' }
  | { key: 'pending'; count: number }
  | { key: 'headerUnsaved' }
  | { key: 'itemsUnsaved'; count: number };

/**
 * Proč leták ještě nejde schválit — stejné podmínky jako `LeafletApprovalService.approve`
 * (řetězec, platnost, `valid_to` nejdřív dnes, žádná `PENDING` položka) a navíc neuložené
 * změny, které by schválení tiše minulo. `today` je ISO datum (`YYYY-MM-DD`).
 */
export function leafletApproveProblems(
  leaflet: LeafletDetail,
  today: string,
  headerDirty: boolean,
  dirtyItemCount: number,
): LeafletApproveProblem[] {
  const problems: LeafletApproveProblem[] = [];
  if (!leaflet.chain) problems.push({ key: 'chain' });
  if (!leaflet.validFrom || !leaflet.validTo) problems.push({ key: 'validity' });
  else if (leaflet.validTo < today) problems.push({ key: 'expired' });
  const pending = leaflet.items.filter((item) => item.status === LeafletItemStatus.Pending).length;
  if (pending > 0) problems.push({ key: 'pending', count: pending });
  if (headerDirty) problems.push({ key: 'headerUnsaved' });
  if (dirtyItemCount > 0) problems.push({ key: 'itemsUnsaved', count: dirtyItemCount });
  return problems;
}

/** Chyby schválení vázané na jednu položku letáku. */
const ITEM_ERROR_CODES: ReadonlySet<string> = new Set<string>([
  ErrorCode.LeafletItemIncomplete,
  ErrorCode.LeafletAnnouncementDuplicate,
  ErrorCode.LeafletItemProductScope,
  ErrorCode.LeafletItemProductConflict,
]);

/**
 * Číslo položky z chyby schválení (`ITEM_ERROR_CODES` nesou v `params[0]` pořadí položky
 * `seq`) — detail na ni pak umí skočit.
 */
export function failedItemSeq(err: unknown): number | null {
  if (!(err instanceof GraphQlAppError)) return null;
  if (!err.code || !ITEM_ERROR_CODES.has(err.code)) return null;
  const seq = Number(err.params[0]);
  return Number.isInteger(seq) && seq > 0 ? seq : null;
}

/**
 * Převod ISO dne na `Date` pro `nz-date-picker` se STEJNOU referencí pro stejný den. Nový
 * objekt v každém cyklu by NgModel bral jako změnu, volal `writeValue()` a stránka by se
 * zacyklila (podrobně `shared/price-entry-form.ts`, `toDate`).
 */
export function isoDateCache(): (iso: string | null) => Date | null {
  const cache = new Map<string, Date>();
  return (iso) => {
    if (iso == null) return null;
    let date = cache.get(iso);
    if (!date) {
      date = new Date(`${iso}T00:00:00`);
      cache.set(iso, date);
    }
    return date;
  };
}

// --- geometrie výřezu

/** Obdélník výřezu v procentech obrázku — kreslí se nad stejným obrázkem, který dostal model. */
export function bboxPercentRect(bbox: LeafletBbox): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  const x = clamp01(bbox.x);
  const y = clamp01(bbox.y);
  return {
    left: x * 100,
    top: y * 100,
    width: Math.min(clamp01(bbox.w), 1 - x) * 100,
    height: Math.min(clamp01(bbox.h), 1 - y) * 100,
  };
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** Výřez rozšířený o okraj (relativně ke stránce), ať je vidět i kontext kolem ceny. */
export function paddedBbox(bbox: LeafletBbox, pad: number): LeafletBbox {
  const x = clamp01(bbox.x - pad);
  const y = clamp01(bbox.y - pad);
  const right = clamp01(bbox.x + bbox.w + pad);
  const bottom = clamp01(bbox.y + bbox.h + pad);
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
}

/**
 * CSS pro náhled výřezu jako pozadí: obrázek stránky se zvětší tak, aby kontejner ukázal právě
 * výřez, a kontejner dostane poměr stran výřezu v pixelech stránky. `maxHeightPx` omezí výšku
 * přes šířku (`maxWidth`), takže se náhled nikdy nezdeformuje. Null u prázdného výřezu.
 */
export function cropView(
  bbox: LeafletBbox,
  page: Pick<LeafletPageImage, 'width' | 'height'>,
  maxHeightPx: number,
): {
  backgroundSize: string;
  backgroundPosition: string;
  aspectRatio: string;
  maxWidth: string;
} | null {
  const w = Math.min(clamp01(bbox.w), 1 - clamp01(bbox.x));
  const h = Math.min(clamp01(bbox.h), 1 - clamp01(bbox.y));
  if (w <= 0 || h <= 0 || page.width <= 0 || page.height <= 0) return null;
  const x = clamp01(bbox.x);
  const y = clamp01(bbox.y);
  // background-position v % zarovná p % obrázku s p % kontejneru: posun x odpovídá x / (1 − w).
  const posX = w >= 1 ? 0 : (x / (1 - w)) * 100;
  const posY = h >= 1 ? 0 : (y / (1 - h)) * 100;
  const ratio = (w * page.width) / (h * page.height);
  return {
    backgroundSize: `${round(100 / w)}% ${round(100 / h)}%`,
    backgroundPosition: `${round(posX)}% ${round(posY)}%`,
    aspectRatio: String(round(ratio)),
    maxWidth: `${Math.round(maxHeightPx * ratio)}px`,
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Kam posunout zvětšenou stránku, aby byl výřez uprostřed viditelné plochy. Rozměry jsou
 * v pixelech: `content` = celý zvětšený obrázek, `viewport` = viditelné okno prohlížeče.
 */
export function scrollTargetForBbox(
  bbox: LeafletBbox,
  content: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const centerX = (clamp01(bbox.x) + clamp01(bbox.w) / 2) * content.width;
  const centerY = (clamp01(bbox.y) + clamp01(bbox.h) / 2) * content.height;
  const maxLeft = Math.max(0, content.width - viewport.width);
  const maxTop = Math.max(0, content.height - viewport.height);
  return {
    left: Math.round(Math.min(maxLeft, Math.max(0, centerX - viewport.width / 2))),
    top: Math.round(Math.min(maxTop, Math.max(0, centerY - viewport.height / 2))),
  };
}

// --- ruční nahrání

/** Typy, které server přijme (`LeafletFileType`, pozná je podle obsahu, ne přípony). */
export const LEAFLET_UPLOAD_ACCEPT =
  'application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp';
const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const ACCEPTED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

/**
 * Předběžná kontrola souboru před nahráním — typ podle MIME nebo přípony (MIME od prohlížeče
 * bývá prázdný nebo nestandardní, třeba `application/x-pdf`); velikost proti
 * `leafletSettings.maxFileMb`. Definitivně rozhoduje server podle obsahu souboru.
 */
export function uploadFileProblem(
  file: { name: string; size: number; type: string },
  maxFileMb: number,
): 'type' | 'size' | null {
  const name = file.name.toLowerCase();
  const typeOk =
    ACCEPTED_TYPES.includes(file.type) || ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!typeOk) return 'type';
  if (file.size > maxFileMb * 1024 * 1024) return 'size';
  return null;
}

/**
 * Smí zvolené zboží nést akci řetězce letáku — stejné pravidlo jako server
 * (`ProductScopeService.isAvailableInChain`, chyba `LEAFLET_ITEM_PRODUCT_SCOPE`): globální
 * zboží ano, zboží řetězce jen téhož, zboží jedné provozovny nikdy. Hledání v katalogu
 * (`productSuggestions` bez obchodu) vrací všechny rozsahy, nabídka je proto filtruje tady.
 * Leták bez řetězce pustí globální zboží i zboží řetězců — rozhodne až schválení.
 */
export function productFitsLeafletChain(product: LeafletProduct, chainId: string | null): boolean {
  switch (product.catalogScope) {
    case ProductScope.Global:
    case ProductScope.LegacyGlobal:
      return true;
    case ProductScope.Chain:
      return chainId == null || product.scopeChain?.id === chainId;
    default:
      return false;
  }
}
