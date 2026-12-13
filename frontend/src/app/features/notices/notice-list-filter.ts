import { NoticeKind, NoticeSentiment } from '../../models/generated/enums';
import { NOTICE_KIND_GROUPS, NOTICE_KIND_SENTIMENT } from '../../shared/notice-display';

/**
 * Filtr veřejného seznamu upozornění `/notices` (docs/upozorneni.md, fáze 3) — žije v URL
 * (`?sentiment=negative&kind=recall&page=2`), ať „Zpět" z detailu zboží vrátí stejný výřez
 * a odkaz jde poslat dál. Hodnoty v URL jsou malými písmeny a s pomlčkou, neznámá hodnota
 * znamená „bez filtru", ne chybu.
 */

export const NOTICE_LIST_PAGE_SIZE = 20;

export interface NoticeListFilter {
  sentiment: NoticeSentiment | null;
  kind: NoticeKind | null;
  page: number;
}

export const DEFAULT_NOTICE_LIST_FILTER: NoticeListFilter = {
  sentiment: null,
  kind: null,
  page: 1,
};

/** Pořadí přepínače sentimentu — `null` = všechna upozornění. */
export const NOTICE_SENTIMENT_FILTERS: readonly (NoticeSentiment | null)[] = [
  null,
  NoticeSentiment.Negative,
  NoticeSentiment.Positive,
];

function toParam(value: string): string {
  return value.toLowerCase().replace(/_/g, '-');
}

function fromParam<T extends string>(
  values: readonly T[],
  param: string | null | undefined,
): T | null {
  const normalized = param ? toParam(param.trim()) : '';
  if (!normalized) return null;
  return values.find((value) => toParam(value) === normalized) ?? null;
}

/**
 * Druh určuje sentiment (docs/upozorneni.md, „Druhy a sentiment") — kdyby URL nesla obojí
 * v rozporu (`?sentiment=positive&kind=recall`), platí druh: ten je konkrétnější.
 */
export function noticeListFilterFromParams(params: {
  get(name: string): string | null;
}): NoticeListFilter {
  const kind = fromParam(Object.values(NoticeKind), params.get('kind'));
  const sentiment = kind
    ? NOTICE_KIND_SENTIMENT[kind]
    : fromParam(Object.values(NoticeSentiment), params.get('sentiment'));
  const page = Number(params.get('page'));
  return { sentiment, kind, page: Number.isInteger(page) && page > 1 ? page : 1 };
}

/** Query parametry pro `router.navigate` — výchozí hodnoty se do URL nepíšou. */
export function noticeListParams(filter: NoticeListFilter): Record<string, string> {
  const params: Record<string, string> = {};
  if (filter.sentiment) params['sentiment'] = toParam(filter.sentiment);
  if (filter.kind) params['kind'] = toParam(filter.kind);
  if (filter.page > 1) params['page'] = String(filter.page);
  return params;
}

export function sameNoticeListFilter(a: NoticeListFilter, b: NoticeListFilter): boolean {
  return a.sentiment === b.sentiment && a.kind === b.kind && a.page === b.page;
}

/** Druhy v nabídce — pro zvolený sentiment jen jeho, bez volby všechny po skupinách. */
export function kindsForSentiment(sentiment: NoticeSentiment | null): NoticeKind[] {
  return NOTICE_KIND_GROUPS.filter((group) => !sentiment || group.sentiment === sentiment).flatMap(
    (group) => [...group.kinds],
  );
}

/** Změna sentimentu: druh jiného sentimentu by dal prázdný seznam, proto se zruší. */
export function withSentiment(
  filter: NoticeListFilter,
  sentiment: NoticeSentiment | null,
): NoticeListFilter {
  const kind =
    filter.kind && kindsForSentiment(sentiment).includes(filter.kind) ? filter.kind : null;
  return { sentiment, kind, page: 1 };
}

export function withKind(filter: NoticeListFilter, kind: NoticeKind | null): NoticeListFilter {
  return { ...filter, kind, page: 1 };
}

export function isFiltered(filter: NoticeListFilter): boolean {
  return filter.sentiment !== null || filter.kind !== null;
}

/** Stránka za koncem (upozornění mezitím skončilo nebo ho moderátor stáhl) → poslední, co je. */
export function lastNoticePage(totalCount: number, pageSize = NOTICE_LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}
