import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTICE_PREFS,
  defaultNoticeCountries,
  effectiveNoticeCountries,
  groupOwnMatches,
  isDefaultNoticePrefs,
  isNewNotice,
  narrowsNoticeList,
  newNoticeCount,
  nextSeenAt,
  noticeCategoriesArg,
  noticeCountriesArg,
  noticeCountryOptions,
  parseNoticePrefs,
  rootNoticeCategories,
  serializeNoticePrefs,
  withNoticeCategories,
  withNoticeCountries,
} from './notice-prefs';

describe('parseNoticePrefs', () => {
  it('falls back to defaults for missing or broken storage', () => {
    expect(parseNoticePrefs(null)).toEqual(DEFAULT_NOTICE_PREFS);
    expect(parseNoticePrefs('')).toEqual(DEFAULT_NOTICE_PREFS);
    expect(parseNoticePrefs('{nope')).toEqual(DEFAULT_NOTICE_PREFS);
    expect(parseNoticePrefs('"CZ"')).toEqual(DEFAULT_NOTICE_PREFS);
    expect(parseNoticePrefs('{"countries":"CZ","categories":5}')).toEqual(DEFAULT_NOTICE_PREFS);
  });

  it('round-trips the stored choice and normalizes country codes', () => {
    const prefs = { countries: ['DE', 'AT'], categories: ['potraviny', 'OTHER'] };
    expect(parseNoticePrefs(serializeNoticePrefs(prefs))).toEqual(prefs);
    expect(parseNoticePrefs('{"countries":["de","de","eu"]}')).toEqual({
      countries: ['DE', 'EU'],
      categories: null,
    });
  });

  it('keeps an explicit empty country list (all countries) but not an empty category list', () => {
    expect(parseNoticePrefs('{"countries":[],"categories":[]}')).toEqual({
      countries: [],
      categories: null,
    });
  });

  it('drops values that are not codes', () => {
    expect(parseNoticePrefs('{"countries":["CZ",1,"<b>",""],"categories":["a b"]}')).toEqual({
      countries: ['CZ'],
      categories: null,
    });
  });
});

describe('country filter', () => {
  it('defaults to the app country plus EU and follows the app country', () => {
    expect(defaultNoticeCountries('cz')).toEqual(['CZ', 'EU']);
    expect(effectiveNoticeCountries(DEFAULT_NOTICE_PREFS, 'CZ')).toEqual(['CZ', 'EU']);
    expect(effectiveNoticeCountries(DEFAULT_NOTICE_PREFS, 'PL')).toEqual(['PL', 'EU']);
    expect(noticeCountriesArg(DEFAULT_NOTICE_PREFS, 'SK')).toEqual(['SK', 'EU']);
  });

  it('sends no country filter when the user wants all countries', () => {
    expect(noticeCountriesArg({ countries: [], categories: null }, 'CZ')).toBeNull();
  });

  it('stores a choice equal to the default as the default', () => {
    const prefs = withNoticeCountries(DEFAULT_NOTICE_PREFS, ['eu', 'CZ'], 'CZ');
    expect(prefs.countries).toBeNull();
    expect(withNoticeCountries(DEFAULT_NOTICE_PREFS, ['CZ', 'DE'], 'CZ').countries).toEqual([
      'CZ',
      'DE',
    ]);
    expect(withNoticeCountries(DEFAULT_NOTICE_PREFS, [], 'CZ').countries).toEqual([]);
  });

  it('offers EU first, then known and selected countries by name', () => {
    const names: Record<string, string> = { CZ: 'Česko', DE: 'Německo', AT: 'Rakousko' };
    expect(
      noticeCountryOptions(['DE', 'CZ', 'EU'], ['AT', 'cz'], (code) => names[code] ?? code, 'cs'),
    ).toEqual(['EU', 'CZ', 'DE', 'AT']);
  });
});

describe('category filter', () => {
  const all = ['potraviny', 'napoje', 'OTHER'];

  it('treats an empty selection and a selection of everything as no filter', () => {
    expect(withNoticeCategories(DEFAULT_NOTICE_PREFS, [], all).categories).toBeNull();
    expect(withNoticeCategories(DEFAULT_NOTICE_PREFS, [...all], all).categories).toBeNull();
    expect(withNoticeCategories(DEFAULT_NOTICE_PREFS, ['potraviny'], all).categories).toEqual([
      'potraviny',
    ]);
  });

  it('builds the query argument', () => {
    expect(noticeCategoriesArg(DEFAULT_NOTICE_PREFS)).toBeNull();
    expect(noticeCategoriesArg({ countries: null, categories: [] })).toBeNull();
    expect(noticeCategoriesArg({ countries: null, categories: ['napoje'] })).toEqual(['napoje']);
    // „Ostatní" zahrnuje i záchytnou kategorii „Nezařazeno" (zboží z účtenky).
    expect(noticeCategoriesArg({ countries: null, categories: ['OTHER'] })).toEqual([
      'OTHER',
      'nezarazeno',
    ]);
  });

  it('lists root categories in curated order', () => {
    const categories = [
      { name: 'Mléko', slug: 'mleko', path: 'potraviny/mleko', sortOrder: 0 },
      { name: 'Drogerie', slug: 'drogerie', path: 'drogerie', sortOrder: 3 },
      { name: 'Potraviny', slug: 'potraviny', path: 'potraviny', sortOrder: 1 },
      { name: 'Dětské zboží', slug: 'detske-zbozi', path: 'detske-zbozi', sortOrder: 3 },
      { name: 'Nezařazeno', slug: 'nezarazeno', path: 'nezarazeno', sortOrder: 90 },
    ];
    expect(rootNoticeCategories(categories, 'cs').map((c) => c.slug)).toEqual([
      'potraviny',
      'detske-zbozi',
      'drogerie',
    ]);
  });

  it('knows whether the list is narrowed and whether the prefs are default', () => {
    expect(isDefaultNoticePrefs(DEFAULT_NOTICE_PREFS)).toBe(true);
    // Výchozí země přehled zužují — prázdný seznam pak může být kvůli nim.
    expect(narrowsNoticeList(DEFAULT_NOTICE_PREFS, 'CZ')).toBe(true);
    const everything = { countries: [], categories: null };
    expect(isDefaultNoticePrefs(everything)).toBe(false);
    expect(narrowsNoticeList(everything, 'CZ')).toBe(false);
  });
});

describe('new own notices', () => {
  const seen = '2026-12-10T12:00:00Z';

  it('compares instants, not strings', () => {
    expect(isNewNotice('2026-12-10T13:30:00+01:00', seen)).toBe(true);
    expect(isNewNotice('2026-12-10T12:30:00+01:00', seen)).toBe(false);
    expect(isNewNotice('2026-12-10T12:00:00Z', seen)).toBe(false);
  });

  it('treats everything as new before the first visit', () => {
    expect(isNewNotice('2020-01-01T00:00:00Z', null)).toBe(true);
    expect(isNewNotice('2020-01-01T00:00:00Z', 'garbage')).toBe(true);
  });

  it('counts each new notice once even when it matches more products', () => {
    const matches = [
      { notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' },
      { notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' },
      { notice: { id: '2' }, matchedAt: '2026-12-12T08:00:00Z' },
      { notice: { id: '3' }, matchedAt: '2026-12-09T08:00:00Z' },
    ];
    expect(newNoticeCount(matches, seen)).toBe(2);
    expect(newNoticeCount(matches, null)).toBe(3);
    expect(newNoticeCount([], seen)).toBe(0);
  });

  it('moves the last seen time forward, never back', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    expect(nextSeenAt(null, now, [])).toBe('2026-12-16T10:00:00.000Z');
    // Hodiny zařízení za serverem — bere se nejnovější viděné zveřejnění.
    expect(nextSeenAt(null, now, ['2026-12-16T10:05:00Z'])).toBe('2026-12-16T10:05:00.000Z');
    expect(nextSeenAt('2026-12-17T00:00:00Z', now, [])).toBe('2026-12-17T00:00:00.000Z');
  });

  it('groups matches by notice and keeps each product once', () => {
    const a = { id: 'n1' };
    const b = { id: 'n2' };
    const grouped = groupOwnMatches([
      { notice: a, product: { id: 'p1' }, matchedAt: '2026-12-01T00:00:00Z' },
      { notice: b, product: null, matchedAt: '2026-12-02T00:00:00Z' },
      // Vazba na druhé zboží potvrzená později — řádek je nový podle ní.
      { notice: a, product: { id: 'p2' }, matchedAt: '2026-12-05T00:00:00Z' },
      { notice: a, product: { id: 'p1' }, matchedAt: '2026-12-01T00:00:00Z' },
    ]);
    expect(grouped).toEqual([
      { notice: a, products: [{ id: 'p1' }, { id: 'p2' }], matchedAt: '2026-12-05T00:00:00Z' },
      { notice: b, products: [], matchedAt: '2026-12-02T00:00:00Z' },
    ]);
  });
});
