import { describe, expect, it } from 'vitest';
import type { ProductNotice, ProductNoticeLink } from '../models/catalog';
import { NoticeKind, NoticeSentiment, NoticeSeverity } from '../models/generated/enums';
import {
  NOTICE_LINK_MARKER,
  badgeFromNotices,
  foreignSourceLang,
  highNotices,
  isLongNoticeBody,
  isHighNotice,
  noticeAlertType,
  noticeChainOnlyNames,
  noticeProducts,
  noticeScopeText,
  noticeScopesForProduct,
  noticeSourceHref,
  noticeSourceLabel,
  noticeTone,
  noticeToneIcon,
  noticeToneLabelKey,
  noticeValidityText,
  primaryLanguage,
  receiptNoticeSummary,
  regionName,
  strongestTone,
  textAroundMarker,
} from './notice-display';

const high = { sentiment: NoticeSentiment.Negative, severity: NoticeSeverity.High };
const info = { sentiment: NoticeSentiment.Negative, severity: NoticeSeverity.Info };
const positive = { sentiment: NoticeSentiment.Positive, severity: NoticeSeverity.Info };

function product(id: string, name = `Zboží ${id}`): NonNullable<ProductNoticeLink['product']> {
  return { id, name, photos: [], externalImage: null };
}

function link(
  id: string,
  productId: string | null,
  options: { lot?: string | null; chain?: string | null; country?: string; hidden?: boolean } = {},
): ProductNoticeLink {
  return {
    id,
    hasProduct: productId !== null,
    lotText: options.lot ?? null,
    chain: options.chain
      ? {
          id: `c-${options.chain}-${options.country ?? 'CZ'}`,
          name: options.chain,
          country: options.country ?? 'CZ',
        }
      : null,
    product: productId && !options.hidden ? product(productId) : null,
  };
}

function notice(overrides: Partial<ProductNotice> = {}): ProductNotice {
  return {
    id: '1',
    kind: NoticeKind.Recall,
    sentiment: NoticeSentiment.Negative,
    severity: NoticeSeverity.High,
    lang: 'cs',
    title: 'Stažení',
    body: 'Text',
    sourceUrl: 'https://www.szpi.gov.cz/clanek',
    sourceName: null,
    sourceLang: null,
    country: 'CZ',
    official: false,
    sourcePublishedAt: null,
    validFrom: '2026-12-01',
    validUntil: null,
    publishedAt: '2026-12-02T10:00:00Z',
    links: [],
    ...overrides,
  };
}

describe('noticeTone', () => {
  it('HIGH negative is danger, other negative warning, positive positive', () => {
    expect(noticeTone(high)).toBe('danger');
    expect(noticeTone(info)).toBe('warning');
    expect(noticeTone(positive)).toBe('positive');
  });

  it('never turns a positive notice into a red warning, even with HIGH', () => {
    expect(noticeTone({ sentiment: NoticeSentiment.Positive, severity: NoticeSeverity.High })).toBe(
      'positive',
    );
  });

  it('maps tone to icon, label key and alert type', () => {
    expect(noticeToneIcon('danger')).toBe('warning');
    expect(noticeToneIcon('warning')).toBe('warning');
    expect(noticeToneIcon('positive')).toBe('trophy');
    expect(noticeToneLabelKey('danger')).toBe('notice.badge.danger');
    expect(noticeAlertType('danger')).toBe('error');
    expect(noticeAlertType('warning')).toBe('warning');
    expect(noticeAlertType('positive')).toBe('success');
  });
});

describe('strongestTone', () => {
  it('picks the most severe tone', () => {
    expect(strongestTone(['positive', 'warning'])).toBe('warning');
    expect(strongestTone(['positive', 'danger', 'warning'])).toBe('danger');
    expect(strongestTone([])).toBeNull();
  });
});

describe('badgeFromNotices', () => {
  it('returns the most severe notice regardless of order', () => {
    expect(badgeFromNotices([positive, info, high])).toEqual(high);
    expect(badgeFromNotices([positive, info])).toEqual(info);
    expect(badgeFromNotices([positive])).toEqual(positive);
  });

  it('is null without notices', () => {
    expect(badgeFromNotices([])).toBeNull();
    expect(badgeFromNotices(null)).toBeNull();
  });
});

describe('highNotices', () => {
  it('keeps only recalls with the do-not-consume severity', () => {
    const recall = notice();
    const finding = notice({ id: '2', kind: NoticeKind.AuthorityFinding, ...info });
    expect(isHighNotice(recall)).toBe(true);
    expect(isHighNotice(finding)).toBe(false);
    expect(highNotices([finding, recall])).toEqual([recall]);
    expect(highNotices(undefined)).toEqual([]);
  });
});

describe('noticeSourceLabel / noticeSourceHref', () => {
  it('prefers the source name, falls back to the domain without www', () => {
    expect(noticeSourceLabel(notice({ sourceName: '  SZPI  ' }))).toBe('SZPI');
    expect(noticeSourceLabel(notice({ sourceName: null }))).toBe('szpi.gov.cz');
    expect(noticeSourceLabel(notice({ sourceName: ' ' }))).toBe('szpi.gov.cz');
  });

  it('links only to http(s) addresses', () => {
    expect(noticeSourceHref(notice())).toBe('https://www.szpi.gov.cz/clanek');
    expect(noticeSourceHref(notice({ sourceUrl: 'javascript:alert(1)' }))).toBeNull();
    expect(noticeSourceLabel(notice({ sourceUrl: 'javascript:alert(1)' }))).toBeNull();
  });
});

describe('noticeValidityText', () => {
  const formatDate = (iso: string) => `[${iso}]`;

  it('says until when only with an end of validity', () => {
    expect(noticeValidityText(notice({ validUntil: '2027-03-01' }), formatDate)).toEqual({
      key: 'notice.validUntil',
      params: { date: '[2027-03-01]' },
    });
    expect(noticeValidityText(notice({ validUntil: null }), formatDate)).toBeNull();
  });
});

describe('noticeScopesForProduct', () => {
  it('returns lot and chain restrictions of links to the given product only', () => {
    const n = notice({
      links: [
        link('a', 'p1', { lot: 'L123, DMT 12/2026', chain: 'Lidl' }),
        link('b', 'p2', { lot: 'jiná šarže' }),
        link('c', 'p1', { chain: 'Albert' }),
      ],
    });
    expect(noticeScopesForProduct(n, 'p1', 'CZ')).toEqual([
      { lotText: 'L123, DMT 12/2026', chainName: 'Lidl' },
      { lotText: null, chainName: 'Albert' },
    ]);
  });

  it('is empty when the notice covers the whole product', () => {
    const n = notice({ links: [link('a', 'p1', { lot: 'L1' }), link('b', 'p1')] });
    expect(noticeScopesForProduct(n, 'p1', 'CZ')).toEqual([]);
  });

  it('ignores blank lot text and duplicate scopes', () => {
    const n = notice({
      links: [link('a', 'p1', { lot: '  ', chain: 'Lidl' }), link('b', 'p1', { chain: 'Lidl' })],
    });
    expect(noticeScopesForProduct(n, 'p1', 'CZ')).toEqual([{ lotText: null, chainName: 'Lidl' }]);
  });

  it('is empty for a product the notice does not link', () => {
    expect(noticeScopesForProduct(notice({ links: [link('a', 'p2')] }), 'p1', 'CZ')).toEqual([]);
  });
});

describe('noticeScopeText', () => {
  it('picks a whole sentence for every combination of lot and chain', () => {
    expect(noticeScopeText({ lotText: 'L1', chainName: 'Lidl' })).toEqual({
      key: 'notice.scope.lotInChain',
      params: { lot: 'L1', chain: 'Lidl' },
    });
    expect(noticeScopeText({ lotText: 'L1', chainName: null })).toEqual({
      key: 'notice.scope.lot',
      params: { lot: 'L1' },
    });
    expect(noticeScopeText({ lotText: null, chainName: 'Lidl' })).toEqual({
      key: 'notice.scope.chain',
      params: { chain: 'Lidl' },
    });
  });
});

describe('noticeProducts / noticeChainOnlyNames', () => {
  it('lists linked products once each, in link order', () => {
    const n = notice({
      links: [link('a', 'p1', { chain: 'Lidl' }), link('b', 'p2'), link('c', 'p1')],
    });
    expect(noticeProducts(n).map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('keeps chains of the same name in two countries apart', () => {
    const n = notice({
      links: [
        link('a', null, { chain: 'Lidl' }),
        link('b', null, { chain: 'Lidl', country: 'SK' }),
        link('c', 'p1', { chain: 'Lidl' }),
        link('d', 'p1', { chain: 'Lidl', country: 'SK' }),
      ],
    });
    expect(noticeChainOnlyNames(n, 'CZ')).toEqual(['Lidl', 'Lidl (SK)']);
    expect(noticeScopesForProduct(n, 'p1', 'CZ').map((scope) => scope.chainName)).toEqual([
      'Lidl',
      'Lidl (SK)',
    ]);
  });

  it('lists only chains linked without a product, once each', () => {
    const n = notice({
      links: [
        link('a', 'p1', { chain: 'Albert' }),
        link('b', null, { chain: 'Lidl' }),
        link('c', null, { chain: 'Lidl' }),
        link('d', null, { chain: 'Penny' }),
      ],
    });
    expect(noticeChainOnlyNames(n, 'CZ')).toEqual(['Lidl', 'Penny']);
  });

  it('does not turn a link to a hidden product into a chain-wide notice', () => {
    const n = notice({ links: [link('a', 'p1', { chain: 'Lidl', hidden: true })] });
    expect(noticeChainOnlyNames(n, 'CZ')).toEqual([]);
    expect(noticeProducts(n)).toEqual([]);
  });
});

describe('isLongNoticeBody', () => {
  it('offers the full text only when the preview would hide something', () => {
    expect(isLongNoticeBody('Krátký text.')).toBe(false);
    expect(isLongNoticeBody('x'.repeat(141))).toBe(true);
    expect(isLongNoticeBody('První odstavec.\nDruhý odstavec.')).toBe(true);
  });
});

describe('receiptNoticeSummary', () => {
  it('counts lines with notices and takes the strongest tone', () => {
    expect(
      receiptNoticeSummary([
        { notices: [] },
        { notices: [positive] },
        { notices: [info, positive] },
      ]),
    ).toEqual({ lineCount: 2, tone: 'warning' });
    expect(receiptNoticeSummary([{ notices: [positive] }, { notices: [high] }])).toEqual({
      lineCount: 2,
      tone: 'danger',
    });
  });

  it('is empty for a receipt without notices', () => {
    expect(receiptNoticeSummary([{ notices: [] }])).toEqual({ lineCount: 0, tone: null });
  });
});

describe('source of a notice', () => {
  it('splits a translated sentence around the link marker', () => {
    expect(textAroundMarker(`Podrobnosti najdeš na ${NOTICE_LINK_MARKER} (1. 12. 2026).`)).toEqual({
      before: 'Podrobnosti najdeš na ',
      after: ' (1. 12. 2026).',
    });
    // Rozbitý překlad bez značky — odkaz se aspoň připojí za text.
    expect(textAroundMarker('Details')).toEqual({ before: 'Details ', after: '' });
  });

  it('reads the primary language subtag', () => {
    expect(primaryLanguage('de-AT')).toBe('de');
    expect(primaryLanguage('PL')).toBe('pl');
    expect(primaryLanguage(' ')).toBeNull();
    expect(primaryLanguage(null)).toBeNull();
  });

  it('offers browser translation only for a source in another language', () => {
    expect(foreignSourceLang(notice({ sourceLang: 'de' }), 'cs')).toBe('de');
    expect(foreignSourceLang(notice({ sourceLang: 'cs-CZ' }), 'cs')).toBeNull();
    expect(foreignSourceLang(notice({ sourceLang: null }), 'cs')).toBeNull();
  });

  it('leaves the EU name to the translation bundle', () => {
    expect(regionName('EU', 'cs-CZ')).toBeNull();
    expect(regionName('de', 'en-GB')).toBe('Germany');
  });
});
