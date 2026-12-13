import { describe, expect, it } from 'vitest';
import { NoticeKind, NoticeSentiment } from '../../models/generated/enums';
import {
  DEFAULT_NOTICE_LIST_FILTER,
  isFiltered,
  kindsForSentiment,
  lastNoticePage,
  noticeListFilterFromParams,
  noticeListParams,
  sameNoticeListFilter,
  withKind,
  withSentiment,
} from './notice-list-filter';

function params(values: Record<string, string>) {
  return { get: (name: string) => values[name] ?? null };
}

describe('noticeListFilterFromParams', () => {
  it('reads sentiment, kind and page from the URL', () => {
    expect(
      noticeListFilterFromParams(
        params({ sentiment: 'negative', kind: 'authority-finding', page: '3' }),
      ),
    ).toEqual({
      sentiment: NoticeSentiment.Negative,
      kind: NoticeKind.AuthorityFinding,
      page: 3,
    });
  });

  it('falls back to no filter for unknown or missing values', () => {
    expect(noticeListFilterFromParams(params({}))).toEqual(DEFAULT_NOTICE_LIST_FILTER);
    expect(
      noticeListFilterFromParams(params({ sentiment: 'bad', kind: 'nope', page: 'x' })),
    ).toEqual(DEFAULT_NOTICE_LIST_FILTER);
    expect(noticeListFilterFromParams(params({ page: '0' })).page).toBe(1);
    expect(noticeListFilterFromParams(params({ page: '2.5' })).page).toBe(1);
  });

  it('lets the kind decide the sentiment when they disagree', () => {
    expect(
      noticeListFilterFromParams(params({ sentiment: 'positive', kind: 'recall' })),
    ).toMatchObject({ sentiment: NoticeSentiment.Negative, kind: NoticeKind.Recall });
  });

  it('accepts upper case and underscores too', () => {
    expect(noticeListFilterFromParams(params({ kind: 'TEST_POSITIVE' })).kind).toBe(
      NoticeKind.TestPositive,
    );
  });
});

describe('noticeListParams', () => {
  it('writes only non-default values, round-tripping the parser', () => {
    const filter = { sentiment: NoticeSentiment.Positive, kind: NoticeKind.Award, page: 2 };
    expect(noticeListParams(filter)).toEqual({ sentiment: 'positive', kind: 'award', page: '2' });
    expect(noticeListFilterFromParams(params(noticeListParams(filter)))).toEqual(filter);
    expect(noticeListParams(DEFAULT_NOTICE_LIST_FILTER)).toEqual({});
  });
});

describe('filter changes', () => {
  it('lists kinds of the chosen sentiment, or all of them grouped', () => {
    expect(kindsForSentiment(NoticeSentiment.Positive)).toEqual([
      NoticeKind.TestPositive,
      NoticeKind.Award,
    ]);
    expect(kindsForSentiment(null)).toHaveLength(5);
  });

  it('drops a kind that does not belong to the new sentiment and resets the page', () => {
    const filter = { sentiment: null, kind: NoticeKind.Recall, page: 4 };
    expect(withSentiment(filter, NoticeSentiment.Positive)).toEqual({
      sentiment: NoticeSentiment.Positive,
      kind: null,
      page: 1,
    });
    expect(withSentiment(filter, NoticeSentiment.Negative)).toEqual({
      sentiment: NoticeSentiment.Negative,
      kind: NoticeKind.Recall,
      page: 1,
    });
  });

  it('resets the page when the kind changes', () => {
    expect(withKind({ sentiment: null, kind: null, page: 3 }, NoticeKind.Award)).toEqual({
      sentiment: null,
      kind: NoticeKind.Award,
      page: 1,
    });
  });

  it('knows whether anything is filtered and compares filters', () => {
    expect(isFiltered(DEFAULT_NOTICE_LIST_FILTER)).toBe(false);
    expect(isFiltered({ ...DEFAULT_NOTICE_LIST_FILTER, kind: NoticeKind.Award })).toBe(true);
    expect(
      sameNoticeListFilter(DEFAULT_NOTICE_LIST_FILTER, { ...DEFAULT_NOTICE_LIST_FILTER }),
    ).toBe(true);
    expect(
      sameNoticeListFilter(DEFAULT_NOTICE_LIST_FILTER, { ...DEFAULT_NOTICE_LIST_FILTER, page: 2 }),
    ).toBe(false);
  });

  it('computes the last page that exists', () => {
    expect(lastNoticePage(0)).toBe(1);
    expect(lastNoticePage(20)).toBe(1);
    expect(lastNoticePage(21)).toBe(2);
  });
});
