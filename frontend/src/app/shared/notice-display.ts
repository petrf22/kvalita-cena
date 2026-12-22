import type { NoticeBadge, ProductNotice, ProductNoticeLink } from '../models/catalog';
import { NoticeKind, NoticeSentiment, NoticeSeverity } from '../models/generated/enums';
import { chainLabel } from './store-label';

/**
 * Čistá logika zobrazení upozornění ke zboží (docs/upozorneni.md, fáze 3) — bez Angularu, ať jde
 * otestovat (`notice-display.spec.ts`). Komponenty `notice-badge.ts`, `notice-card.ts`
 * a `notice-recall-alert.ts` z ní jen kreslí; server už vrací jen aktivní upozornění
 * s potvrzenými vazbami a v pořadí HIGH → negativní → nejnovější.
 */

/**
 * Sentiment je určený druhem (docs/upozorneni.md, „Druhy a sentiment"; server
 * `NoticeKind.sentiment()`). Klient ho potřebuje dřív, než upozornění uloží — barva štítku
 * a skupina v nabídce druhu se mění hned při výběru.
 */
export const NOTICE_KIND_SENTIMENT: Record<NoticeKind, NoticeSentiment> = {
  [NoticeKind.Recall]: NoticeSentiment.Negative,
  [NoticeKind.AuthorityFinding]: NoticeSentiment.Negative,
  [NoticeKind.TestNegative]: NoticeSentiment.Negative,
  [NoticeKind.TestPositive]: NoticeSentiment.Positive,
  [NoticeKind.Award]: NoticeSentiment.Positive,
};

/** Nabídka druhu po skupinách podle sentimentu — negativní nahoře, chodí jich víc. */
export const NOTICE_KIND_GROUPS: readonly {
  sentiment: NoticeSentiment;
  kinds: readonly NoticeKind[];
}[] = [
  {
    sentiment: NoticeSentiment.Negative,
    kinds: [NoticeKind.Recall, NoticeKind.AuthorityFinding, NoticeKind.TestNegative],
  },
  { sentiment: NoticeSentiment.Positive, kinds: [NoticeKind.TestPositive, NoticeKind.Award] },
];

/**
 * Tón upozornění — určuje barvu i ikonu. `danger` je HIGH („nejíst/nepoužívat, vrátit", smí ho
 * mít jen stažení z prodeje), `warning` ostatní negativní, `positive` ocenění a úspěch v testu.
 * Barvy jsou tokeny z docs/design.md (`--kc-danger`, `--kc-warning*`, `--kc-success*`), stejné
 * jako na mobilu: `nz-alert`/`nz-tag` dostanou předvolbu podle [noticeAlertType] a k ní třídu
 * z [noticeToneClass], která výchozí žlutou a zelenou ng-zorro přebije (`styles.css`).
 */
export type NoticeTone = 'danger' | 'warning' | 'positive';

/** Pořadí závažnosti tónů — souhrn účtenky a ikonka řádku berou ten nejzávažnější. */
const TONE_RANK: Record<NoticeTone, number> = { danger: 0, warning: 1, positive: 2 };

export function noticeTone(badge: Pick<NoticeBadge, 'sentiment' | 'severity'>): NoticeTone {
  // Pozitivní HIGH server nepřipustí (NOTICE_SEVERITY_INVALID); kdyby přece přišlo, nesmí se
  // z ocenění stát červený výstražný trojúhelník.
  if (badge.sentiment === NoticeSentiment.Positive) return 'positive';
  return badge.severity === NoticeSeverity.High ? 'danger' : 'warning';
}

/** Nejzávažnější tón ze seznamu, `null` pro prázdný. */
export function strongestTone(tones: Iterable<NoticeTone>): NoticeTone | null {
  let strongest: NoticeTone | null = null;
  for (const tone of tones) {
    if (strongest === null || TONE_RANK[tone] < TONE_RANK[strongest]) strongest = tone;
  }
  return strongest;
}

/** Ikona z ng-zorro (registrace v `icons-provider.ts`): výstražný trojúhelník, nebo pohár. */
export function noticeToneIcon(tone: NoticeTone): 'warning' | 'trophy' {
  return tone === 'positive' ? 'trophy' : 'warning';
}

/** Textová alternativa ikonky (aria-label a tooltip) — kořenový bundle, `notice.badge.*`. */
export function noticeToneLabelKey(tone: NoticeTone): string {
  return `notice.badge.${tone}`;
}

/** Předvolba `nz-alert` — barvu pozadí, okraje i ikony nese ng-zorro. */
/** Třída k `nz-alert`/`nz-tag`, která přebije barvy předvolby tokeny; HIGH zůstává `error`. */
export function noticeToneClass(tone: NoticeTone): string {
  switch (tone) {
    case 'danger':
      return '';
    case 'warning':
      return 'kc-tone-warning';
    case 'positive':
      return 'kc-tone-positive';
  }
}

export function noticeAlertType(tone: NoticeTone): 'error' | 'warning' | 'success' {
  switch (tone) {
    case 'danger':
      return 'error';
    case 'warning':
      return 'warning';
    case 'positive':
      return 'success';
  }
}

/**
 * Ikonka pro seznam upozornění, která už klient má (řádek účtenky) — stejné pravidlo jako server
 * u `Product.noticeBadge` (`ProductNoticeService.badgeOf`): nejzávažnější vyhrává. Na řádku
 * účtenky se NEbere `product.noticeBadge`: ten neví nic o datu nákupu ani řetězci a ukázal by
 * stažení, které se tohohle nákupu netýká.
 */
export function badgeFromNotices(
  notices: readonly Pick<ProductNotice, 'sentiment' | 'severity'>[] | null | undefined,
): NoticeBadge | null {
  let top: NoticeBadge | null = null;
  for (const notice of notices ?? []) {
    if (top === null || TONE_RANK[noticeTone(notice)] < TONE_RANK[noticeTone(top)]) {
      top = { sentiment: notice.sentiment, severity: notice.severity };
    }
  }
  return top;
}

/** Stažení z prodeje s pokynem „nejíst, vrátit" — musí být vidět hned, ne až po rozbalení. */
export function isHighNotice(notice: Pick<ProductNotice, 'severity' | 'sentiment'>): boolean {
  return noticeTone(notice) === 'danger';
}

export function highNotices<T extends Pick<ProductNotice, 'severity' | 'sentiment'>>(
  notices: readonly T[] | null | undefined,
): T[] {
  return (notices ?? []).filter(isHighNotice);
}

/** Odkaz na zdroj — jen http/https, stejné pravidlo jako `ProductNoticeService.isHttpUrl`. */
export function isHttpUrl(value: string | null | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
  } catch {
    return false;
  }
}

/** Hostitel odkazu bez `www.` — popisek zdroje, když chybí jeho název. */
export function sourceHost(value: string | null | undefined): string | null {
  if (!isHttpUrl(value)) return null;
  return new URL(value!.trim()).hostname.replace(/^www\./, '');
}

/** Popisek odkazu na zdroj: název zdroje, jinak doména (bez `www.`). */
export function noticeSourceLabel(
  notice: Pick<ProductNotice, 'sourceName' | 'sourceUrl'>,
): string | null {
  return notice.sourceName?.trim() || sourceHost(notice.sourceUrl);
}

/**
 * Adresa, na kterou smí vést odkaz „Zdroj" — server zveřejní jen http(s), ale odkaz z dat se
 * do `href` nedává naslepo (`javascript:` by Angular jen označil jako `unsafe:`, odkaz by vedl
 * nikam a vypadal funkčně).
 */
export function noticeSourceHref(notice: Pick<ProductNotice, 'sourceUrl'>): string | null {
  return isHttpUrl(notice.sourceUrl) ? notice.sourceUrl.trim() : null;
}

/** Text s parametry pro `TranslocoService.translate` — šablona/komponenta ho jen přeloží. */
export interface TextKey {
  key: string;
  params: Record<string, string>;
}

/**
 * „Platí do …" — jen když platnost končí. `validUntil = null` znamená bez konce a nic se
 * nepíše (věta „platí do neurčita" by u stažení z prodeje zněla jako slib).
 */
export function noticeValidityText(
  notice: Pick<ProductNotice, 'validUntil'>,
  formatDate: (iso: string) => string,
): TextKey | null {
  if (!notice.validUntil) return null;
  return { key: 'notice.validUntil', params: { date: formatDate(notice.validUntil) } };
}

/**
 * Omezení upozornění u konkrétního zboží: šarže/DMT a řetězec z vazeb na TOTO zboží (jedno
 * upozornění může mířit na víc zboží). Prázdný seznam = týká se celého zboží všude — buď
 * nemá omezenou vazbu, nebo má aspoň jednu bez šarže i řetězce, a ta ostatní pokrývá.
 */
export interface NoticeScope {
  lotText: string | null;
  /** Název s kódem země, když řetězec není domácí (`chainLabel`). */
  chainName: string | null;
}

export function noticeScopesForProduct(
  notice: Pick<ProductNotice, 'links'>,
  productId: string,
  homeCountry: string,
): NoticeScope[] {
  const scopes: NoticeScope[] = [];
  const seen = new Set<string>();
  for (const link of notice.links) {
    if (link.product?.id !== productId) continue;
    const lotText = link.lotText?.trim() || null;
    const chainName = link.chain ? chainLabel(link.chain, homeCountry) : null;
    if (!lotText && !chainName) return [];
    const key = `${lotText ?? ''}\u0000${link.chain?.id ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    scopes.push({ lotText, chainName });
  }
  return scopes;
}

/**
 * Věta k omezení — celá věta je v překladu a parametry jsou jen data (šarže, název řetězce),
 * docs/lokalizace.md: přeložený kus věty se do `{{param}}` nedává.
 */
export function noticeScopeText(scope: NoticeScope): TextKey {
  if (scope.lotText && scope.chainName) {
    return {
      key: 'notice.scope.lotInChain',
      params: { lot: scope.lotText, chain: scope.chainName },
    };
  }
  if (scope.lotText) return { key: 'notice.scope.lot', params: { lot: scope.lotText } };
  return { key: 'notice.scope.chain', params: { chain: scope.chainName ?? '' } };
}

export type NoticeLinkProduct = NonNullable<ProductNoticeLink['product']>;

/** Zboží z vazeb bez opakování, v pořadí vazeb — seznam `/notices`. */
export function noticeProducts(notice: Pick<ProductNotice, 'links'>): NoticeLinkProduct[] {
  const products = new Map<string, NoticeLinkProduct>();
  for (const link of notice.links) {
    if (link.product && !products.has(link.product.id)) products.set(link.product.id, link.product);
  }
  return [...products.values()];
}

/**
 * Řetězce z vazeb BEZ zboží (problém prodejen řetězce, ne konkrétního výrobku) — seznam
 * `/notices`. Řetězec u vazby na zboží patří k tomu zboží (`noticeScopesForProduct`).
 * Rozhoduje `hasProduct`, ne `product == null` — vazba na skryté nebo zamítnuté zboží chodí
 * s `product: null` a stažení jednoho výrobku by se vydávalo za varování před celým řetězcem.
 */
export function noticeChainOnlyNames(
  notice: Pick<ProductNotice, 'links'>,
  homeCountry: string,
): string[] {
  // Podle id — Lidl v Česku a na Slovensku jsou dva řetězce.
  const names = new Map<string, string>();
  for (const link of notice.links) {
    if (link.chain && !link.hasProduct) {
      names.set(link.chain.id, chainLabel(link.chain, homeCountry));
    }
  }
  return [...names.values()];
}

/**
 * Text, který se v seznamu zkrátí na pár řádků a nabídne „Zobrazit celé" — u kratšího by
 * tlačítko nic neodkrylo. Práh odpovídá zhruba třem řádkům na úzkém displeji; zalomení řádku
 * v textu znamená víc odstavců, ty se do tří řádků nevejdou nikdy.
 */
export const NOTICE_BODY_PREVIEW_CHARS = 140;

export function isLongNoticeBody(body: string): boolean {
  return body.length > NOTICE_BODY_PREVIEW_CHARS || body.includes('\n');
}

/**
 * Souhrn nad řádky účtenky: kolik řádků má upozornění k tomuhle nákupu a nejzávažnější tón
 * (banner nad řádky). `ReceiptLine.notices` už filtruje server, klient jen počítá.
 */
export function receiptNoticeSummary(
  lines: readonly { notices: readonly Pick<ProductNotice, 'sentiment' | 'severity'>[] }[],
): { lineCount: number; tone: NoticeTone | null } {
  const withNotices = lines.filter((line) => line.notices.length > 0);
  return {
    lineCount: withNotices.length,
    tone: strongestTone(withNotices.flatMap((line) => line.notices.map(noticeTone))),
  };
}

/**
 * Zástupný znak odkazu ve větě „Podrobnosti najdeš na {{source}}." — celá věta zůstává
 * v překladu (docs/lokalizace.md: do parametru jen data, nikdy kus věty), šablona ji podle
 * značky rozdělí a doprostřed vloží odkaz. Znaky ze soukromé oblasti Unicode v překladu
 * ani v názvu zdroje nebývají.
 */
export const NOTICE_LINK_MARKER = '';

/** Text před a za značkou odkazu; bez značky (rozbitý překlad) celý text před odkazem. */
export function textAroundMarker(
  text: string,
  marker = NOTICE_LINK_MARKER,
): { before: string; after: string } {
  const index = text.indexOf(marker);
  if (index < 0) return { before: `${text} `, after: '' };
  return { before: text.slice(0, index), after: text.slice(index + marker.length) };
}

/** Primární podznačka jazyka (`de-AT` → `de`), malými písmeny; prázdná = neznámý jazyk. */
export function primaryLanguage(tag: string | null | undefined): string | null {
  const primary = tag?.trim().split(/[-_]/)[0]?.toLowerCase();
  return primary ? primary : null;
}

/**
 * Jazyk originální stránky zdroje, pokud se liší od jazyka appky — pak karta řekne, že si
 * stránku může uživatel přeložit v prohlížeči. Server zdroj nepřekládá ani nekopíruje
 * (autorské právo), odkaz vede vždy na originál.
 */
export function foreignSourceLang(
  notice: Pick<ProductNotice, 'sourceLang'>,
  appLang: string,
): string | null {
  const source = primaryLanguage(notice.sourceLang);
  return source && source !== primaryLanguage(appLang) ? source : null;
}

/** Název jazyka v jazyce appky přes `Intl.DisplayNames` — vlastní překlady jazyků appka nemá. */
export function languageName(code: string, intlTag: string): string {
  try {
    return new Intl.DisplayNames([intlTag], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Název země v jazyce appky přes `Intl.DisplayNames`. `EU` (celoevropský zdroj) vrací `null`
 * — ten má vlastní překlad (`notice.countryEu`), název z `Intl` se mezi prohlížeči liší.
 */
export function regionName(code: string, intlTag: string): string | null {
  const upper = code.trim().toUpperCase();
  if (upper === 'EU') return null;
  try {
    return new Intl.DisplayNames([intlTag], { type: 'region' }).of(upper) ?? upper;
  } catch {
    return upper;
  }
}
