import type {
  ModerationNotice,
  ModerationNoticeLink,
  ProductSummary,
  RetailChain,
} from '../../models/catalog';
import {
  ErrorCode,
  NoticeKind,
  NoticeLinkStatus,
  NoticeSentiment,
  NoticeSeverity,
  NoticeStatus,
  type NetContentUom,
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

/** Pořadí přepínače stavu ve frontě — výchozí jsou návrhy (to, co čeká na moderátora). */
export const NOTICE_STATUS_FILTERS: readonly NoticeStatus[] = [
  NoticeStatus.Draft,
  NoticeStatus.Published,
  NoticeStatus.Rejected,
  NoticeStatus.Withdrawn,
];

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
  chain: RetailChain | null;
  lotText: string;
  confirmed: boolean;
  /** Jistota (0–1) a zdůvodnění od agenta — jen ke čtení. Server je drží podle dvojice
   *  zboží + řetězec, takže změna řetězce u navržené vazby je zahodí. */
  confidence: number | null;
  reason: string | null;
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
  };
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

/**
 * `NoticeInput` pro `saveNotice` — vazby se posílají VŠECHNY, server je nahradí celé
 * (`replaceLinks`), a nepotvrzená vazba zůstane jen návrhem. Bez druhu `null` (druh je
 * v kontraktu povinný a editor ho nevolí za moderátora).
 */
export function buildNoticeInput(form: NoticeForm): NoticeInput | null {
  if (!form.kind) return null;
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
  return problems;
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
  if (!form.links.some((link) => link.confirmed)) problems.push(ErrorCode.NoticeLinkRequired);
  return problems;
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

/** Nepotvrzené vazby — při zveřejnění (i uložení zveřejněného) je server zahodí. */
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
