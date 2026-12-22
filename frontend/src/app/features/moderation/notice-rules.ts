import type { ChainChoice } from '../../shared/chain-select';
import type {
  ModerationNotice,
  ModerationNoticeLink,
  ModerationNoticeTranslation,
  ProductSummary,
} from '../../models/catalog';
import {
  ErrorCode,
  NoticeKind,
  NoticeLinkStatus,
  NoticeSentiment,
  NoticeSeverity,
  NoticeStatus,
  type NetContentUom,
  type NoticeMatchMethod,
} from '../../models/generated/enums';
import type { NoticeInput } from '../../models/generated/graphql';
import {
  NOTICE_KIND_GROUPS,
  NOTICE_KIND_SENTIMENT,
  isHttpUrl,
  sourceHost,
} from '../../shared/notice-display';

/**
 * Čistá logika editoru upozornění ke zboží (docs/upozorneni.md, „Moderace") — bez Angularu,
 * ať jde otestovat (`notice-rules.spec.ts`). Server pravidla vynucuje sám
 * (`ProductNoticeService.validateContent`); tady se jen předem řekne, co by odmítl, aby
 * moderátor nemusel zkoušet uložit naslepo.
 */

/** Limity `ProductNoticeService.MAX_TITLE`/`MAX_BODY` — kontrolu délky dělá i server. */
export const NOTICE_TITLE_MAX = 120;
export const NOTICE_BODY_MAX = 800;
/** Limit `ProductNoticeService.MAX_LOT` — delší šarži server odmítne (`NOTICE_LOT_TOO_LONG`). */
export const NOTICE_LOT_MAX = 300;

// Sentiment podle druhu a nabídka druhů po skupinách — sdílené s veřejným seznamem `/notices`.
export { NOTICE_KIND_GROUPS, NOTICE_KIND_SENTIMENT };

/**
 * Fronta navržených vazeb (`moderationNotices(withSuggestedLinks: true)`) — návrhy i už
 * ZVEŘEJNĚNÉ nálezy, které mají nepotvrzenou vazbu (párování bez EANu, nově vzniklé zboží).
 * Není to stav upozornění, proto vlastní hodnota vedle stavů.
 */
export const SUGGESTED_LINKS_FILTER = 'SUGGESTED_LINKS';

export type NoticeQueueFilter = NoticeStatus | typeof SUGGESTED_LINKS_FILTER;

/** Pořadí přepínače ve frontě — výchozí jsou návrhy (to, co čeká na moderátora). */
export const NOTICE_STATUS_FILTERS: readonly NoticeQueueFilter[] = [
  NoticeStatus.Draft,
  SUGGESTED_LINKS_FILTER,
  NoticeStatus.Published,
  NoticeStatus.Rejected,
  NoticeStatus.Withdrawn,
];

/** Argumenty `moderationNotices` pro volbu ve frontě — u navržených vazeb server stav ignoruje. */
export function noticeQueueQuery(filter: NoticeQueueFilter): {
  status: NoticeStatus | null;
  withSuggestedLinks: boolean;
} {
  return filter === SUGGESTED_LINKS_FILTER
    ? { status: null, withSuggestedLinks: true }
    : { status: filter, withSuggestedLinks: false };
}

/** Barva štítku druhu (předvolba `nz-tag`, docs/design.md) — podle sentimentu, ne druhu. */
export function sentimentTagColor(sentiment: NoticeSentiment): string {
  return sentiment === NoticeSentiment.Negative ? 'volcano' : 'green';
}

/**
 * Zboží ve vazbě. Uložené upozornění nese i EAN a jednotku gramáže; zboží vybrané z hledání
 * (`productSuggestions`) jen souhrn — doplní se po uložení, server vrací vazby celé.
 */
export type NoticeLinkProduct = ProductSummary & {
  gtin?: string | null;
  netContentUom?: NetContentUom | null;
};

/** Rozpracovaná vazba v editoru. `key` je jen pro vykreslení — server id vazeb při každém
 *  uložení zahodí a založí znovu (`replaceLinks`), stabilní identita mezi uloženími není. */
export interface NoticeLinkDraft {
  key: string;
  product: NoticeLinkProduct | null;
  chain: ChainChoice | null;
  lotText: string;
  confirmed: boolean;
  /** Jistota (0–1) a zdůvodnění od agenta — jen ke čtení. Server je drží podle dvojice
   *  zboží + řetězec, takže změna řetězce u navržené vazby je zahodí. */
  confidence: number | null;
  reason: string | null;
  /** Jak vazba vznikla — jen ke čtení; nová vazba z editoru je `null` (server ji uloží jako MANUAL). */
  matchMethod: NoticeMatchMethod | null;
}

/**
 * Překlad shrnutí do dalšího jazyka appky. Primární jazyk (`ModerationNotice.lang`) se upravuje
 * v titulku a textu výš, mezi překlady nepatří — server by ho stejně neuložil.
 */
export interface NoticeTranslationDraft {
  lang: string;
  title: string;
  body: string;
  /** Strojový překlad od agenta — server ho po změně textu přepne na ruční. */
  machineTranslated: boolean;
}

/** Stav formuláře editoru. Data jsou ISO dny (`YYYY-MM-DD`), jak je nese skalár `Date`. */
export interface NoticeForm {
  id: string | null;
  kind: NoticeKind | null;
  severity: NoticeSeverity;
  title: string;
  body: string;
  sourceUrl: string;
  sourceName: string;
  sourcePublishedAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
  moderatorNote: string;
  links: NoticeLinkDraft[];
  /** Úřední zdroj — jen ke čtení; smí být zveřejněný i bez vazby na zboží. */
  official: boolean;
  translations: NoticeTranslationDraft[];
}

/** Ruční založení moderátorem — druh se vybírá vědomě, výchozí žádný není. */
export function emptyNoticeForm(today: string): NoticeForm {
  return {
    id: null,
    kind: null,
    severity: NoticeSeverity.Info,
    title: '',
    body: '',
    sourceUrl: '',
    sourceName: '',
    sourcePublishedAt: null,
    validFrom: today,
    validUntil: null,
    moderatorNote: '',
    links: [],
    official: false,
    translations: [],
  };
}

export function linkDraftFromNotice(link: ModerationNoticeLink): NoticeLinkDraft {
  return {
    key: `saved-${link.id}`,
    product: link.product ?? null,
    chain: link.chain ?? null,
    lotText: link.lotText ?? '',
    confirmed: link.status === NoticeLinkStatus.Confirmed,
    confidence: link.confidence ?? null,
    reason: link.reason ?? null,
    matchMethod: link.matchMethod ?? null,
  };
}

/** Překlady bez primárního jazyka, seřazené podle jazyka (pořadí z editoru se nemění). */
export function translationDraftsFromNotice(
  notice: Pick<ModerationNotice, 'lang'> & { translations: readonly ModerationNoticeTranslation[] },
): NoticeTranslationDraft[] {
  return notice.translations
    .filter((translation) => translation.lang !== notice.lang)
    .map((translation) => ({
      lang: translation.lang,
      title: translation.title,
      body: translation.body,
      machineTranslated: translation.machineTranslated,
    }))
    .sort((a, b) => a.lang.localeCompare(b.lang));
}

export function noticeFormFromNotice(notice: ModerationNotice): NoticeForm {
  return {
    id: notice.id,
    kind: notice.kind,
    severity: notice.severity,
    title: notice.title,
    body: notice.body,
    sourceUrl: notice.sourceUrl ?? '',
    sourceName: notice.sourceName ?? '',
    sourcePublishedAt: notice.sourcePublishedAt ?? null,
    validFrom: notice.validFrom,
    validUntil: notice.validUntil ?? null,
    moderatorNote: notice.moderatorNote ?? '',
    links: notice.links.map(linkDraftFromNotice),
    official: notice.official,
    translations: translationDraftsFromNotice(notice),
  };
}

/** `HIGH` („nejíst/nepoužívat, vrátit") smí mít jen stažení z prodeje (docs/upozorneni.md). */
export function allowedSeverities(kind: NoticeKind | null): readonly NoticeSeverity[] {
  return kind === NoticeKind.Recall
    ? [NoticeSeverity.Info, NoticeSeverity.High]
    : [NoticeSeverity.Info];
}

/** Změna druhu — u jiného než `RECALL` závažnost spadne na `INFO`, jinak by uložení odmítl
 *  server (`NOTICE_SEVERITY_INVALID`). Zpátky na `HIGH` se sama nevrací: musí to říct zdroj. */
export function withKind(form: NoticeForm, kind: NoticeKind): NoticeForm {
  const severity = allowedSeverities(kind).includes(form.severity)
    ? form.severity
    : NoticeSeverity.Info;
  return { ...form, kind, severity };
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Otisk překladů — jen to, co server ukládá (jazyk, titulek, text), bez příznaku strojového. */
export function translationsFingerprint(translations: readonly NoticeTranslationDraft[]): string {
  return JSON.stringify(
    translations.map((translation) => [
      translation.lang,
      translation.title.trim(),
      translation.body.trim(),
    ]),
  );
}

/**
 * `NoticeInput` pro `saveNotice` — vazby se posílají VŠECHNY, server je nahradí celé
 * (`replaceLinks`), a nepotvrzená vazba zůstane jen návrhem (i u zveřejněného upozornění —
 * fronta navržených vazeb). Bez druhu `null` (druh je v kontraktu povinný a editor ho nevolí
 * za moderátora).
 *
 * Překlady se posílají jen tehdy, když je moderátor změnil (`stored` = překlady z posledního
 * uložení, `null` u nového upozornění): bez hodnoty je server nechá, jak jsou, a nezměněný
 * strojový překlad tak zůstane označený jako strojový.
 */
export function buildNoticeInput(
  form: NoticeForm,
  stored: readonly NoticeTranslationDraft[] | null = null,
): NoticeInput | null {
  if (!form.kind) return null;
  const translationsChanged =
    stored === null
      ? form.translations.length > 0
      : translationsFingerprint(form.translations) !== translationsFingerprint(stored);
  return {
    id: form.id,
    kind: form.kind,
    severity: allowedSeverities(form.kind).includes(form.severity)
      ? form.severity
      : NoticeSeverity.Info,
    title: form.title.trim(),
    body: form.body.trim(),
    sourceUrl: blankToNull(form.sourceUrl),
    sourceName: blankToNull(form.sourceName),
    sourcePublishedAt: form.sourcePublishedAt,
    validFrom: form.validFrom,
    validUntil: form.validUntil,
    moderatorNote: blankToNull(form.moderatorNote),
    links: form.links.map((link) => ({
      productId: link.product?.id ?? null,
      chainId: link.chain?.id ?? null,
      lotText: blankToNull(link.lotText),
      confirmed: link.confirmed,
    })),
    ...(translationsChanged
      ? {
          translations: form.translations.map((translation) => ({
            lang: translation.lang,
            title: translation.title.trim(),
            body: translation.body.trim(),
          })),
        }
      : {}),
  };
}

/** Totéž, co server bere jako identitu vazby (`linkKey` v `ProductNoticeService`). */
export function linkIdentity(link: Pick<NoticeLinkDraft, 'product' | 'chain'>): string {
  return `${link.product?.id ?? ''}:${link.chain?.id ?? ''}`;
}

/** Je zboží už navázané bez omezení na řetězec? Nové zboží z hledání přichází bez řetězce. */
export function hasUnscopedProductLink(
  links: readonly NoticeLinkDraft[],
  productId: string,
): boolean {
  return links.some((link) => link.product?.id === productId && !link.chain);
}

/**
 * Vazby, které by server odmítl nebo tiše sloučil: vazba bez zboží i řetězce
 * (`NOTICE_LINK_INVALID`) a druhá vazba se stejným zbožím a řetězcem (server ji zahodí
 * a s ní i jinou šarži, kterou moderátor vyplnil).
 */
export function linkProblems(links: readonly NoticeLinkDraft[]): {
  incomplete: Set<string>;
  duplicate: Set<string>;
} {
  const incomplete = new Set<string>();
  const duplicate = new Set<string>();
  const seen = new Map<string, string>();
  for (const link of links) {
    if (!link.product && !link.chain) {
      incomplete.add(link.key);
      continue;
    }
    const identity = linkIdentity(link);
    const first = seen.get(identity);
    if (first) {
      duplicate.add(first);
      duplicate.add(link.key);
    } else {
      seen.set(identity, link.key);
    }
  }
  return { incomplete, duplicate };
}

// Zdroj upozornění čte i veřejné zobrazení (shared/notice-display.ts) — jedno pravidlo pro obě.
export { isHttpUrl, sourceHost };

/**
 * EAN pro zobrazení — server drží GTIN-14 doplněný nulami zleva, na obalu i ve zdrojích
 * (SZPI, RASFF) je ale EAN-13, takže se jedna vedoucí nula indikátoru balení odřízne.
 */
export function displayGtin(gtin: string | null | undefined): string | null {
  if (!gtin) return null;
  return gtin.length === 14 && gtin.startsWith('0') ? gtin.slice(1) : gtin;
}

/**
 * Proč teď nejde uložit — kódy z kontraktu chyb (docs/lokalizace.md), ať se ukáže stejný text,
 * jaký by vrátil server. Prázdný titulek/text návrh uložit smí, požaduje je až zveřejnění.
 */
export function saveProblems(form: NoticeForm): ErrorCode[] {
  const problems: ErrorCode[] = [];
  if (form.title.trim().length > NOTICE_TITLE_MAX) problems.push(ErrorCode.NoticeTitleTooLong);
  if (form.body.trim().length > NOTICE_BODY_MAX) problems.push(ErrorCode.NoticeBodyTooLong);
  if (form.sourceUrl.trim() && !isHttpUrl(form.sourceUrl)) {
    problems.push(ErrorCode.NoticeSourceInvalid);
  }
  if (form.validFrom && form.validUntil && form.validUntil < form.validFrom) {
    problems.push(ErrorCode.NoticeValidityInvalid);
  }
  if (form.links.some((link) => link.lotText.trim().length > NOTICE_LOT_MAX)) {
    problems.push(ErrorCode.NoticeLotTooLong);
  }
  const { incomplete } = linkProblems(form.links);
  if (incomplete.size > 0) problems.push(ErrorCode.NoticeLinkInvalid);
  // Překlad má stejné limity jako primární text (`ProductNoticeService.replaceTranslations`).
  if (
    !problems.includes(ErrorCode.NoticeTitleTooLong) &&
    form.translations.some((translation) => translation.title.trim().length > NOTICE_TITLE_MAX)
  ) {
    problems.push(ErrorCode.NoticeTitleTooLong);
  }
  if (
    !problems.includes(ErrorCode.NoticeBodyTooLong) &&
    form.translations.some((translation) => translation.body.trim().length > NOTICE_BODY_MAX)
  ) {
    problems.push(ErrorCode.NoticeBodyTooLong);
  }
  return problems;
}

/**
 * Překlady bez titulku nebo textu — server je tiše vynechá (a tím smaže), proto je editor
 * před uložením ukáže jako chybu. Úplně prázdný překlad se má odebrat, ne nechat.
 */
export function incompleteTranslations(translations: readonly NoticeTranslationDraft[]): string[] {
  return translations
    .filter((translation) => !translation.title.trim() || !translation.body.trim())
    .map((translation) => translation.lang);
}

/** Jazyky appky, do kterých ještě překlad není — nabídka „Přidat překlad". */
export function missingTranslationLangs(
  allLangs: readonly string[],
  primaryLang: string,
  translations: readonly NoticeTranslationDraft[],
): string[] {
  const present = new Set([primaryLang, ...translations.map((translation) => translation.lang)]);
  return allLangs.filter((lang) => !present.has(lang));
}

/**
 * Co navíc chybí ke zveřejnění (docs/upozorneni.md, „Moderace", bod 3). `today` je ISO datum —
 * prošlé upozornění server zveřejnit odmítne, nikde by se neukázalo.
 */
export function publishProblems(form: NoticeForm, today: string): ErrorCode[] {
  const problems: ErrorCode[] = [];
  if (form.validUntil && form.validUntil < today) problems.push(ErrorCode.NoticeValidityExpired);
  if (!form.title.trim()) problems.push(ErrorCode.NoticeTitleRequired);
  if (!form.body.trim()) problems.push(ErrorCode.NoticeBodyRequired);
  if (!form.sourceUrl.trim()) problems.push(ErrorCode.NoticeSourceRequired);
  // Úřední nález smí být zveřejněný i bez vazby — ukáže se v přehledu upozornění a ke zboží
  // se připojí, až vznikne zboží se stejným EANem (`ProductNoticeService.requireConfirmedLink`).
  if (!form.official && !hasConfirmedLink(form.links)) {
    problems.push(ErrorCode.NoticeLinkRequired);
  }
  return problems;
}

export function hasConfirmedLink(links: readonly NoticeLinkDraft[]): boolean {
  return links.some((link) => link.confirmed);
}

/**
 * Co brání uložit už ZVEŘEJNĚNÉ upozornění — server ho ukládá se stejnými podmínkami jako při
 * zveřejnění, až na platnost: prošlý konec i začátek v budoucnu odmítne jen tehdy, když je
 * moderátor změnil (`ProductNoticeService.save`). Upozornění, které propadlo samo, jde tak dál opravit, aniž by
 * se kvůli překlepu muselo znovu prodloužit; nové datum v minulosti by ho naopak tiše schovalo.
 */
export function publishedSaveProblems(
  form: NoticeForm,
  today: string,
  stored: { validFrom: string | null; validUntil: string | null },
): ErrorCode[] {
  const problems =
    form.validUntil === stored.validUntil
      ? publishProblems(form, today).filter((code) => code !== ErrorCode.NoticeValidityExpired)
      : publishProblems(form, today);
  // Odložený začátek by upozornění do toho dne schoval stejně jako prošlý konec.
  if (form.validFrom && form.validFrom > today && form.validFrom !== stored.validFrom) {
    problems.push(ErrorCode.NoticeValidityNotStarted);
  }
  return problems;
}

/**
 * Nepotvrzené vazby — zůstanou jen návrhem i po zveřejnění (fronta navržených vazeb),
 * uživatelé je neuvidí.
 */
export function unconfirmedLinkCount(links: readonly NoticeLinkDraft[]): number {
  return links.filter((link) => !link.confirmed).length;
}

/** Počty vazeb pro řádek fronty. */
export function linkStatusCounts(links: readonly { status: NoticeLinkStatus }[]): {
  confirmed: number;
  suggested: number;
} {
  const confirmed = links.filter((link) => link.status === NoticeLinkStatus.Confirmed).length;
  return { confirmed, suggested: links.length - confirmed };
}

/** Zamítnuté a stažené upozornění server upravit nedovolí (`NOTICE_STATE_INVALID`). */
export function isReadOnlyStatus(status: NoticeStatus | null): boolean {
  return status === NoticeStatus.Rejected || status === NoticeStatus.Withdrawn;
}

/** Otisk formuláře pro „neuložené změny" — bez lokálních klíčů vazeb a údajů od agenta. */
export function formFingerprint(form: NoticeForm): string {
  return JSON.stringify({
    ...form,
    title: form.title.trim(),
    body: form.body.trim(),
    links: form.links.map((link) => ({
      productId: link.product?.id ?? null,
      chainId: link.chain?.id ?? null,
      lotText: link.lotText.trim(),
      confirmed: link.confirmed,
    })),
    translations: translationsFingerprint(form.translations),
  });
}

/**
 * Předvyplnění konce platnosti (`noticeDefaultValidUntil`) platí, jen dokud ho moderátor
 * ručně nezměnil (`auto`), a jen pro druh a začátek platnosti, pro které se server ptal —
 * odpověď na dřívější volbu druhu nesmí přepsat novější.
 */
export interface ValidUntilPrefill {
  auto: boolean;
  kind: NoticeKind | null;
  validFrom: string | null;
}

export function shouldApplyDefaultValidUntil(
  current: ValidUntilPrefill,
  requested: { kind: NoticeKind; validFrom: string | null },
): boolean {
  return (
    current.auto && current.kind === requested.kind && current.validFrom === requested.validFrom
  );
}
