import { describe, expect, it } from 'vitest';
import type { ModerationNotice, ProductSummary } from '../../models/catalog';
import { ErrorCode } from '../../models/generated/enums';
import {
  NOTICE_BODY_MAX,
  NOTICE_LOT_MAX,
  NOTICE_TITLE_MAX,
  NoticeForm,
  NoticeLinkDraft,
  allowedSeverities,
  buildNoticeInput,
  displayGtin,
  emptyNoticeForm,
  formFingerprint,
  hasUnscopedProductLink,
  incompleteTranslations,
  isHttpUrl,
  isReadOnlyStatus,
  linkProblems,
  linkStatusCounts,
  missingTranslationLangs,
  noticeFormFromNotice,
  noticeQueueQuery,
  publishProblems,
  publishedSaveProblems,
  saveProblems,
  shouldApplyDefaultValidUntil,
  sourceHost,
  unconfirmedLinkCount,
  withKind,
} from './notice-rules';

const TODAY = '2026-12-13';

/** Jen pole, na která pravidla sahají — zbytek fragmentu ProductSummaryFields testu nevadí. */
function product(id: string, name = `Zboží ${id}`): ProductSummary {
  return { id, name } as ProductSummary;
}

const albert: NoticeLinkDraft['chain'] = { id: '7', name: 'Albert', chainType: 'CHAIN' };

function link(key: string, values: Partial<NoticeLinkDraft> = {}): NoticeLinkDraft {
  return {
    key,
    product: null,
    chain: null,
    lotText: '',
    confirmed: true,
    confidence: null,
    reason: null,
    matchMethod: null,
    ...values,
  };
}

function form(values: Partial<NoticeForm> = {}): NoticeForm {
  return { ...emptyNoticeForm('2026-12-13'), kind: 'RECALL', ...values };
}

describe('závažnost podle druhu', () => {
  it('vysokou závažnost smí mít jen stažení z prodeje', () => {
    expect(allowedSeverities('RECALL')).toEqual(['INFO', 'HIGH']);
    expect(allowedSeverities('AUTHORITY_FINDING')).toEqual(['INFO']);
    expect(allowedSeverities('AWARD')).toEqual(['INFO']);
    expect(allowedSeverities(null)).toEqual(['INFO']);
  });

  it('změna druhu z RECALL jinam přepne HIGH na INFO', () => {
    const changed = withKind(form({ kind: 'RECALL', severity: 'HIGH' }), 'TEST_NEGATIVE');
    expect(changed.kind).toBe('TEST_NEGATIVE');
    expect(changed.severity).toBe('INFO');
  });

  it('návrat na RECALL vysokou závažnost sám nevrátí — musí ji říct zdroj', () => {
    const back = withKind(withKind(form({ severity: 'HIGH' }), 'AWARD'), 'RECALL');
    expect(back.severity).toBe('INFO');
  });

  it('RECALL s HIGH zůstane HIGH', () => {
    expect(withKind(form({ severity: 'HIGH' }), 'RECALL').severity).toBe('HIGH');
  });
});

describe('sestavení NoticeInput', () => {
  it('bez druhu se nic neposílá', () => {
    expect(buildNoticeInput(emptyNoticeForm('2026-12-13'))).toBeNull();
  });

  it('ořízne texty, prázdné volitelné pole pošle jako null a vazby pošle všechny', () => {
    const input = buildNoticeInput(
      form({
        id: '42',
        title: '  Stažení sušenek  ',
        body: ' Plíseň v šarži. ',
        sourceUrl: '  ',
        sourceName: ' SZPI ',
        sourcePublishedAt: '2026-12-01',
        validUntil: '2027-03-13',
        moderatorNote: '   ',
        links: [
          link('a', { product: product('1'), lotText: ' L123 ', confirmed: true }),
          link('b', { product: product('2'), chain: albert, confirmed: false }),
          link('c', { chain: albert }),
        ],
      }),
    );
    expect(input).toEqual({
      id: '42',
      kind: 'RECALL',
      severity: 'INFO',
      title: 'Stažení sušenek',
      body: 'Plíseň v šarži.',
      sourceUrl: null,
      sourceName: 'SZPI',
      sourcePublishedAt: '2026-12-01',
      validFrom: '2026-12-13',
      validUntil: '2027-03-13',
      moderatorNote: null,
      links: [
        { productId: '1', chainId: null, lotText: 'L123', confirmed: true },
        { productId: '2', chainId: '7', lotText: null, confirmed: false },
        { productId: null, chainId: '7', lotText: null, confirmed: true },
      ],
    });
  });

  it('HIGH u jiného druhu než RECALL se nepošle ani při rozbitém stavu formuláře', () => {
    expect(buildNoticeInput(form({ kind: 'AWARD', severity: 'HIGH' }))?.severity).toBe('INFO');
  });

  it('nové upozornění jde bez id — server ho založí', () => {
    expect(buildNoticeInput(form())?.id).toBeNull();
  });

  it('překlady pošle jen změněné — nezměněný strojový překlad má zůstat strojový', () => {
    const de = { lang: 'de', title: 'Rückruf', body: 'Schimmel.', machineTranslated: true };
    const saved = form({ id: '42', translations: [de] });
    expect(buildNoticeInput(saved, [de])).not.toHaveProperty('translations');
    // Jen okrajové mezery — server text ořízne, změna to není.
    expect(
      buildNoticeInput({ ...saved, translations: [{ ...de, title: ' Rückruf ' }] }, [de]),
    ).not.toHaveProperty('translations');
    expect(
      buildNoticeInput({ ...saved, translations: [{ ...de, body: ' Schimmel im Keks. ' }] }, [de])
        ?.translations,
    ).toEqual([{ lang: 'de', title: 'Rückruf', body: 'Schimmel im Keks.' }]);
    // Odebraný poslední překlad = prázdný seznam, server překlady smaže.
    expect(buildNoticeInput({ ...saved, translations: [] }, [de])?.translations).toEqual([]);
  });

  it('nové upozornění pošle překlady, jen když nějaké má', () => {
    expect(buildNoticeInput(form())).not.toHaveProperty('translations');
    const en = { lang: 'en', title: 'Recall', body: 'Mould.', machineTranslated: false };
    expect(buildNoticeInput(form({ translations: [en] }))?.translations).toEqual([
      { lang: 'en', title: 'Recall', body: 'Mould.' },
    ]);
  });
});

describe('převzetí upozornění ze serveru', () => {
  const notice = {
    id: '5',
    kind: 'RECALL',
    sentiment: 'NEGATIVE',
    severity: 'HIGH',
    status: 'DRAFT',
    origin: 'AGENT',
    title: 'Titulek',
    body: 'Text',
    sourceUrl: null,
    sourceName: null,
    sourcePublishedAt: null,
    lang: 'cs',
    official: true,
    translations: [
      { lang: 'sk', title: 'Titulok', body: 'Text SK', machineTranslated: true },
      // Agent ukládá i primární jazyk — mezi překlady v editoru nepatří.
      { lang: 'cs', title: 'Titulek', body: 'Text', machineTranslated: true },
      { lang: 'de', title: 'Titel', body: 'Text DE', machineTranslated: false },
    ],
    validFrom: '2026-12-10',
    validUntil: null,
    moderatorNote: 'Ověřit šarži',
    createdAt: '2026-12-10T08:00:00Z',
    updatedAt: '2026-12-10T08:00:00Z',
    publishedAt: null,
    withdrawnAt: null,
    withdrawReason: null,
    links: [
      {
        id: '91',
        status: 'SUGGESTED',
        confidence: 0.82,
        reason: 'Shoda EAN',
        matchMethod: 'BRAND_MODEL',
        lotText: null,
        chain: null,
        product: { id: '1', name: 'Sušenky' },
      },
      {
        id: '92',
        status: 'CONFIRMED',
        confidence: null,
        reason: null,
        lotText: 'L1',
        chain: albert,
        product: null,
      },
    ],
  } as unknown as ModerationNotice;

  it('navržená vazba je nepotvrzená a nese jistotu i důvod od agenta', () => {
    const result = noticeFormFromNotice(notice);
    expect(result.links[0]).toMatchObject({
      key: 'saved-91',
      confirmed: false,
      confidence: 0.82,
      reason: 'Shoda EAN',
      lotText: '',
    });
    expect(result.links[0].matchMethod).toBe('BRAND_MODEL');
    expect(result.links[1]).toMatchObject({ confirmed: true, lotText: 'L1', product: null });
    expect(result.links[1].matchMethod).toBeNull();
    expect(result.sourceUrl).toBe('');
    expect(result.moderatorNote).toBe('Ověřit šarži');
    expect(result.official).toBe(true);
  });

  it('překlady bez primárního jazyka, seřazené podle jazyka', () => {
    expect(noticeFormFromNotice(notice).translations).toEqual([
      { lang: 'de', title: 'Titel', body: 'Text DE', machineTranslated: false },
      { lang: 'sk', title: 'Titulok', body: 'Text SK', machineTranslated: true },
    ]);
  });

  it('nezměněný formulář má stejný otisk jako načtený', () => {
    const loaded = noticeFormFromNotice(notice);
    expect(formFingerprint({ ...loaded, links: [...loaded.links] })).toBe(formFingerprint(loaded));
    expect(formFingerprint({ ...loaded, title: 'Jiný' })).not.toBe(formFingerprint(loaded));
    const [first, ...rest] = loaded.translations;
    expect(
      formFingerprint({ ...loaded, translations: [{ ...first, body: 'Jinak' }, ...rest] }),
    ).not.toBe(formFingerprint(loaded));
  });
});

describe('vazby', () => {
  it('vazba bez zboží i řetězce je neúplná', () => {
    const problems = linkProblems([link('a'), link('b', { chain: albert })]);
    expect([...problems.incomplete]).toEqual(['a']);
    expect(problems.duplicate.size).toBe(0);
  });

  it('stejné zboží se stejným řetězcem je duplicitní, s jiným řetězcem ne', () => {
    const problems = linkProblems([
      link('a', { product: product('1') }),
      link('b', { product: product('1'), chain: albert }),
      link('c', { product: product('1') }),
    ]);
    expect([...problems.duplicate].sort()).toEqual(['a', 'c']);
  });

  it('zboží z hledání je už navázané, jen když má vazbu bez řetězce', () => {
    const scoped = [link('a', { product: product('1'), chain: albert })];
    expect(hasUnscopedProductLink(scoped, '1')).toBe(false);
    expect(hasUnscopedProductLink([...scoped, link('b', { product: product('1') })], '1')).toBe(
      true,
    );
  });

  it('počty potvrzených a navržených vazeb', () => {
    expect(
      linkStatusCounts([{ status: 'CONFIRMED' }, { status: 'SUGGESTED' }, { status: 'SUGGESTED' }]),
    ).toEqual({ confirmed: 1, suggested: 2 });
    expect(unconfirmedLinkCount([link('a'), link('b', { confirmed: false })])).toBe(1);
  });
});

describe('kontroly před uložením a zveřejněním', () => {
  it('rozpracovaný návrh bez textu uložit jde, zveřejnit ne', () => {
    const draft = form({ title: '', body: '' });
    expect(saveProblems(draft)).toEqual([]);
    expect(publishProblems(draft, TODAY)).toEqual([
      ErrorCode.NoticeTitleRequired,
      ErrorCode.NoticeBodyRequired,
      ErrorCode.NoticeSourceRequired,
      ErrorCode.NoticeLinkRequired,
    ]);
  });

  it('zveřejnění potřebuje aspoň jednu POTVRZENOU vazbu', () => {
    const ready = form({
      title: 'T',
      body: 'B',
      sourceUrl: 'https://www.szpi.gov.cz/x',
      links: [link('a', { product: product('1'), confirmed: false })],
    });
    expect(publishProblems(ready, TODAY)).toEqual([ErrorCode.NoticeLinkRequired]);
    expect(
      publishProblems({ ...ready, links: [link('a', { product: product('1') })] }, TODAY),
    ).toEqual([]);
  });

  it('úřední nález jde zveřejnit i bez potvrzené vazby', () => {
    const official = form({
      title: 'T',
      body: 'B',
      sourceUrl: 'https://ec.europa.eu/safety-gate/x',
      official: true,
      links: [link('a', { product: product('1'), confirmed: false })],
    });
    expect(publishProblems(official, TODAY)).toEqual([]);
    expect(publishProblems({ ...official, links: [] }, TODAY)).toEqual([]);
    expect(
      publishedSaveProblems({ ...official, links: [] }, TODAY, {
        validFrom: official.validFrom,
        validUntil: null,
      }),
    ).toEqual([]);
  });

  it('prošlé upozornění nejde zveřejnit, konec platnosti dnes ještě ano', () => {
    const ready = form({
      title: 'T',
      body: 'B',
      sourceUrl: 'https://www.szpi.gov.cz/x',
      validFrom: '2026-09-01',
      links: [link('a', { product: product('1') })],
    });
    expect(publishProblems({ ...ready, validUntil: '2026-12-12' }, TODAY)).toEqual([
      ErrorCode.NoticeValidityExpired,
    ]);
    expect(publishProblems({ ...ready, validUntil: TODAY }, TODAY)).toEqual([]);
  });

  it('zveřejněné, které propadlo samo, jde opravit; nové datum v minulosti ne', () => {
    const stored = (validUntil: string | null) => ({ validFrom: '2026-09-01', validUntil });
    const expired = form({
      title: 'T',
      body: 'B',
      sourceUrl: 'https://www.szpi.gov.cz/x',
      validFrom: '2026-09-01',
      validUntil: '2026-12-12',
      links: [link('a', { product: product('1') })],
    });
    expect(publishedSaveProblems(expired, TODAY, stored('2026-12-12'))).toEqual([]);
    expect(publishedSaveProblems(expired, TODAY, stored(null))).toEqual([
      ErrorCode.NoticeValidityExpired,
    ]);
    expect(publishedSaveProblems(expired, TODAY, stored('2026-12-31'))).toEqual([
      ErrorCode.NoticeValidityExpired,
    ]);
    // Začátek platnosti odložený do budoucna by upozornění schoval; uložený projde.
    const future = { ...expired, validFrom: '2026-12-20', validUntil: null };
    expect(
      publishedSaveProblems(future, TODAY, { validFrom: '2026-09-01', validUntil: null }),
    ).toEqual([ErrorCode.NoticeValidityNotStarted]);
    expect(
      publishedSaveProblems(future, TODAY, { validFrom: '2026-12-20', validUntil: null }),
    ).toEqual([]);
    // Ostatní podmínky zveřejnění platí dál.
    expect(publishedSaveProblems({ ...expired, title: '' }, TODAY, stored('2026-12-12'))).toEqual([
      ErrorCode.NoticeTitleRequired,
    ]);
  });

  it('šarže delší než limit blokuje uložení — server ji odmítne, neořízne', () => {
    const lot = (lotText: string) =>
      form({ links: [link('a', { product: product('1'), lotText })] });
    expect(saveProblems(lot('L'.repeat(NOTICE_LOT_MAX)))).toEqual([]);
    expect(saveProblems(lot('L'.repeat(NOTICE_LOT_MAX + 1)))).toEqual([ErrorCode.NoticeLotTooLong]);
  });

  it('příliš dlouhý text, neplatný odkaz, obrácená platnost a neúplná vazba blokují uložení', () => {
    const broken = form({
      title: 'x'.repeat(NOTICE_TITLE_MAX + 1),
      body: 'y'.repeat(NOTICE_BODY_MAX + 1),
      sourceUrl: 'javascript:alert(1)',
      validFrom: '2026-12-13',
      validUntil: '2026-12-12',
      links: [link('a')],
    });
    expect(saveProblems(broken)).toEqual([
      ErrorCode.NoticeTitleTooLong,
      ErrorCode.NoticeBodyTooLong,
      ErrorCode.NoticeSourceInvalid,
      ErrorCode.NoticeValidityInvalid,
      ErrorCode.NoticeLinkInvalid,
    ]);
  });

  it('překlad má stejné limity délky jako primární text', () => {
    const translation = (title: string, body: string) =>
      form({ translations: [{ lang: 'de', title, body, machineTranslated: false }] });
    expect(saveProblems(translation('T', 'B'))).toEqual([]);
    expect(saveProblems(translation('x'.repeat(NOTICE_TITLE_MAX + 1), 'B'))).toEqual([
      ErrorCode.NoticeTitleTooLong,
    ]);
    expect(saveProblems(translation('T', 'y'.repeat(NOTICE_BODY_MAX + 1)))).toEqual([
      ErrorCode.NoticeBodyTooLong,
    ]);
    // Stejný kód se nehlásí dvakrát, když je dlouhý primární text i překlad.
    expect(
      saveProblems({
        ...translation('x'.repeat(NOTICE_TITLE_MAX + 1), 'B'),
        title: 'x'.repeat(NOTICE_TITLE_MAX + 1),
      }),
    ).toEqual([ErrorCode.NoticeTitleTooLong]);
  });

  it('překlad bez titulku nebo textu je neúplný — server by ho tiše smazal', () => {
    expect(
      incompleteTranslations([
        { lang: 'de', title: 'T', body: 'B', machineTranslated: false },
        { lang: 'en', title: ' ', body: 'B', machineTranslated: false },
        { lang: 'pl', title: 'T', body: '', machineTranslated: true },
      ]),
    ).toEqual(['en', 'pl']);
  });

  it('nabídka nového překladu vynechá primární jazyk a hotové překlady', () => {
    expect(
      missingTranslationLangs(['cs', 'sk', 'en', 'pl', 'de'], 'cs', [
        { lang: 'de', title: 'T', body: 'B', machineTranslated: false },
      ]),
    ).toEqual(['sk', 'en', 'pl']);
  });

  it('délka se počítá bez okrajových mezer, stejně jako na serveru', () => {
    expect(saveProblems(form({ title: ` ${'x'.repeat(NOTICE_TITLE_MAX)} ` }))).toEqual([]);
  });

  it('zamítnuté a stažené upozornění je jen ke čtení', () => {
    expect(isReadOnlyStatus('REJECTED')).toBe(true);
    expect(isReadOnlyStatus('WITHDRAWN')).toBe(true);
    expect(isReadOnlyStatus('DRAFT')).toBe(false);
    expect(isReadOnlyStatus('PUBLISHED')).toBe(false);
  });
});

describe('fronta moderace', () => {
  it('navržené vazby nejsou stav — server dostane příznak, ne stav', () => {
    expect(noticeQueueQuery('SUGGESTED_LINKS')).toEqual({
      status: null,
      withSuggestedLinks: true,
    });
    expect(noticeQueueQuery('PUBLISHED')).toEqual({
      status: 'PUBLISHED',
      withSuggestedLinks: false,
    });
  });
});

describe('předvyplnění konce platnosti', () => {
  it('platí, dokud ho moderátor ručně nezměnil', () => {
    const requested = { kind: 'RECALL' as const, validFrom: '2026-12-13' };
    expect(shouldApplyDefaultValidUntil({ auto: true, ...requested }, requested)).toBe(true);
    expect(shouldApplyDefaultValidUntil({ auto: false, ...requested }, requested)).toBe(false);
  });

  it('pozdní odpověď pro dřívější druh nebo začátek platnosti se zahodí', () => {
    const requested = { kind: 'RECALL' as const, validFrom: '2026-12-13' };
    expect(
      shouldApplyDefaultValidUntil(
        { auto: true, kind: 'AWARD', validFrom: '2026-12-13' },
        requested,
      ),
    ).toBe(false);
    expect(
      shouldApplyDefaultValidUntil(
        { auto: true, kind: 'RECALL', validFrom: '2026-12-20' },
        requested,
      ),
    ).toBe(false);
  });
});

describe('zobrazení', () => {
  it('odkaz na zdroj jen přes http/https', () => {
    expect(isHttpUrl('https://www.szpi.gov.cz/clanek')).toBe(true);
    expect(isHttpUrl('http://example.org')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('ftp://example.org')).toBe(false);
    expect(isHttpUrl('www.szpi.gov.cz')).toBe(false);
    expect(isHttpUrl('')).toBe(false);
  });

  it('popisek zdroje bez názvu je hostitel bez www', () => {
    expect(sourceHost('https://www.szpi.gov.cz/clanek?id=1')).toBe('szpi.gov.cz');
    expect(sourceHost('javascript:alert(1)')).toBeNull();
    expect(sourceHost(null)).toBeNull();
  });

  it('EAN-13 se ukáže bez nuly, kterou server doplnil na GTIN-14', () => {
    expect(displayGtin('08594001234567')).toBe('8594001234567');
    expect(displayGtin('18594001234564')).toBe('18594001234564');
    expect(displayGtin(null)).toBeNull();
  });
});
