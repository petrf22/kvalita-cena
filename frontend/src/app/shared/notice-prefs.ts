/**
 * Nastavení přehledu upozornění (`/notices`) a počet nových upozornění k vlastnímu zboží
 * (docs/upozorneni.md) — čistá logika bez Angularu, ať jde otestovat (`notice-prefs.spec.ts`).
 * Stav drží `NoticeFeedService`.
 *
 * Volba zemí a kategorií je jen na klientovi (localStorage), server ji dostane jako argumenty
 * `productNotices`/`myNoticeMatches` a nikam ji neukládá — stejný princip jako volba jazyka
 * a země (docs/lokalizace.md, „Volba jazyka je na klientovi").
 */

/** Celoevropský zdroj (RASFF, Safety Gate) — server ho drží jako zemi `EU`. */
export const NOTICE_COUNTRY_EU = 'EU';

/** Hodnota filtru kategorií pro nález bez kategorie (`ProductNoticeService.ListFilter.OTHER`). */
export const NOTICE_CATEGORY_OTHER = 'OTHER';

/**
 * Záchytná kořenová kategorie „Nezařazeno" (`ReceiptReviewService.UNCATEGORIZED_SLUG`) — nese
 * ji zboží z účtenky, a nález k němu ji tak může zdědit. Pro uživatele je to totéž co „Ostatní",
 * proto se v nabídce samostatně neukazuje a s „Ostatní" se posílá spolu.
 */
export const NOTICE_CATEGORY_UNCATEGORIZED = 'nezarazeno';

export interface NoticePrefs {
  /**
   * Země zdroje. `null` = výchozí — země z nastavení appky a EU, a to i po pozdější změně
   * země appky. Prázdný seznam = všechny země (server bere prázdný filtr jako „bez filtru").
   */
  countries: string[] | null;
  /** Slugy kořenových kategorií a `OTHER`. `null` = všechny. */
  categories: string[] | null;
}

export const DEFAULT_NOTICE_PREFS: NoticePrefs = { countries: null, categories: null };

/** Kód země nebo slug kategorie — co do filtru projde z localStorage. */
const CODE_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

function readCodes(value: unknown, normalize: (code: string) => string): string[] | null {
  if (!Array.isArray(value)) return null;
  const codes = value
    .filter((item): item is string => typeof item === 'string' && CODE_PATTERN.test(item))
    .map(normalize);
  return [...new Set(codes)];
}

/**
 * Uložené nastavení — poškozená nebo cizí hodnota v localStorage znamená výchozí nastavení,
 * ne chybu (stejně jako neznámá hodnota filtru v URL).
 */
export function parseNoticePrefs(raw: string | null | undefined): NoticePrefs {
  if (!raw) return DEFAULT_NOTICE_PREFS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_NOTICE_PREFS;
    const record = parsed as Record<string, unknown>;
    const categories = readCodes(record['categories'], (code) => code);
    return {
      countries: readCodes(record['countries'], (code) => code.toUpperCase()),
      categories: categories && categories.length > 0 ? categories : null,
    };
  } catch {
    return DEFAULT_NOTICE_PREFS;
  }
}

export function serializeNoticePrefs(prefs: NoticePrefs): string {
  return JSON.stringify(prefs);
}

/** Výchozí země: ta z nastavení appky a celoevropské zdroje. */
export function defaultNoticeCountries(appCountry: string): string[] {
  const country = appCountry.toUpperCase();
  return country === NOTICE_COUNTRY_EU ? [country] : [country, NOTICE_COUNTRY_EU];
}

/** Země, které jsou v nastavení vybrané — výchozí se dopočítají ze země appky. */
export function effectiveNoticeCountries(prefs: NoticePrefs, appCountry: string): string[] {
  return prefs.countries ?? defaultNoticeCountries(appCountry);
}

/** Argument `countries` pro `productNotices` — `null` = všechny země. */
export function noticeCountriesArg(prefs: NoticePrefs, appCountry: string): string[] | null {
  const countries = effectiveNoticeCountries(prefs, appCountry);
  return countries.length > 0 ? countries : null;
}

/**
 * Argument `categories` pro `productNotices` i `myNoticeMatches` — `null` = všechny. „Ostatní"
 * zahrnuje i záchytnou kategorii „Nezařazeno".
 */
export function noticeCategoriesArg(prefs: NoticePrefs): string[] | null {
  if (!prefs.categories || prefs.categories.length === 0) return null;
  return prefs.categories.includes(NOTICE_CATEGORY_OTHER) &&
    !prefs.categories.includes(NOTICE_CATEGORY_UNCATEGORIZED)
    ? [...prefs.categories, NOTICE_CATEGORY_UNCATEGORIZED]
    : prefs.categories;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  return left.size === new Set(b).size && b.every((item) => left.has(item));
}

/**
 * Nová volba zemí. Výběr shodný s výchozím se uloží jako výchozí (`null`) — po změně země
 * appky se pak přehled přepne s ní, místo aby zůstal u staré země.
 */
export function withNoticeCountries(
  prefs: NoticePrefs,
  countries: readonly string[],
  appCountry: string,
): NoticePrefs {
  const normalized = [...new Set(countries.map((code) => code.toUpperCase()))];
  return {
    ...prefs,
    countries: sameSet(normalized, defaultNoticeCountries(appCountry)) ? null : normalized,
  };
}

/**
 * Nová volba kategorií. Prázdný výběr i výběr všech nabízených znamenají totéž — žádný filtr.
 */
export function withNoticeCategories(
  prefs: NoticePrefs,
  categories: readonly string[],
  allOptions: readonly string[],
): NoticePrefs {
  const normalized = [...new Set(categories)];
  const all = allOptions.length > 0 && allOptions.every((option) => normalized.includes(option));
  return { ...prefs, categories: normalized.length === 0 || all ? null : normalized };
}

export function isDefaultNoticePrefs(prefs: NoticePrefs): boolean {
  return prefs.countries === null && noticeCategoriesArg(prefs) === null;
}

/** Zužuje nastavení přehled? Výchozí země zužují vždy (jen země appky a EU). */
export function narrowsNoticeList(prefs: NoticePrefs, appCountry: string): boolean {
  return noticeCountriesArg(prefs, appCountry) !== null || noticeCategoriesArg(prefs) !== null;
}

/**
 * Nabídka zemí: celoevropské zdroje první, pak země, které appka zná, a k nim vybrané země
 * mimo číselník (ať je jde z výběru odebrat), seřazené podle názvu v jazyce appky.
 */
export function noticeCountryOptions(
  known: readonly string[],
  selected: readonly string[],
  label: (code: string) => string,
  locale: string,
): string[] {
  const collator = new Intl.Collator(locale);
  const codes = new Set([...known, ...selected].map((code) => code.toUpperCase()));
  codes.delete(NOTICE_COUNTRY_EU);
  const sorted = [...codes].sort((a, b) => collator.compare(label(a), label(b)));
  return [NOTICE_COUNTRY_EU, ...sorted];
}

/** Kategorie z dotazu `Categories` — hierarchii nese `path`, kořen nemá lomítko. */
export interface NoticeCategorySource {
  name: string;
  slug: string;
  path: string;
  sortOrder: number;
}

/** Kořenové kategorie v kurátorském pořadí (`sortOrder`, pak název), bez „Nezařazeno". */
export function rootNoticeCategories<T extends NoticeCategorySource>(
  categories: readonly T[],
  locale: string,
): T[] {
  const collator = new Intl.Collator(locale);
  return categories
    .filter(
      (category) => !category.path.includes('/') && category.slug !== NOTICE_CATEGORY_UNCATEGORIZED,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || collator.compare(a.name, b.name));
}

// --- nová upozornění k vlastnímu zboží

function timeOf(iso: string | null | undefined): number {
  if (!iso) return Number.NaN;
  return Date.parse(iso);
}

/**
 * Je shoda nová od posledního zobrazení přehledu? Rozhoduje `OwnNoticeMatch.matchedAt` —
 * novější ze zveřejnění upozornění a potvrzení vazby na zboží (moderátor ji může potvrdit
 * až po zveřejnění), ne `notice.publishedAt`. Bez uloženého času je nové všechno — uživatel
 * přehled ještě neviděl. Porovnává se okamžik, ne text (server posílá pásmo).
 */
export function isNewNotice(matchedAt: string, lastSeenAt: string | null): boolean {
  const seen = timeOf(lastSeenAt);
  if (Number.isNaN(seen)) return true;
  const matched = timeOf(matchedAt);
  return !Number.isNaN(matched) && matched > seen;
}

/**
 * Počet nových upozornění pro odznak v menu. Jedno upozornění se může týkat víc kusů zboží
 * uživatele (`OwnNoticeMatch` je pár upozornění + zboží), počítá se ale jednou.
 */
export function newNoticeCount(
  matches: readonly { notice: { id: string }; matchedAt: string }[],
  lastSeenAt: string | null,
): number {
  const ids = new Set<string>();
  for (const match of matches) {
    if (isNewNotice(match.matchedAt, lastSeenAt)) ids.add(match.notice.id);
  }
  return ids.size;
}

/**
 * Čas posledního zobrazení po otevření přehledu: teď, nebo nejnovější shoda (`matchedAt`),
 * kterou uživatel právě viděl, pokud je pozdější — hodiny zařízení se můžou za serverem opožďovat
 * a už viděné upozornění by pak naskočilo jako nové. Nikdy se neposouvá zpátky.
 */
export function nextSeenAt(
  previous: string | null,
  now: Date,
  matchedAts: readonly string[],
): string {
  let latest = now.getTime();
  for (const value of [previous, ...matchedAts]) {
    const time = timeOf(value);
    if (!Number.isNaN(time) && time > latest) latest = time;
  }
  return new Date(latest).toISOString();
}

/**
 * Páry upozornění + zboží z `myNoticeMatches` po upozorněních, v pořadí ze serveru — jedno
 * upozornění k víc kusům zboží uživatele je v přehledu jeden řádek.
 */
export function groupOwnMatches<N extends { id: string }, P extends { id: string }>(
  matches: readonly { notice: N; product: P | null; matchedAt: string }[],
): { notice: N; products: P[]; matchedAt: string }[] {
  const groups = new Map<string, { notice: N; products: P[]; matchedAt: string }>();
  for (const match of matches) {
    let group = groups.get(match.notice.id);
    if (!group) {
      group = { notice: match.notice, products: [], matchedAt: match.matchedAt };
      groups.set(match.notice.id, group);
    } else if (timeOf(match.matchedAt) > timeOf(group.matchedAt)) {
      // Řádek je nový, když je nová kterákoli jeho shoda.
      group.matchedAt = match.matchedAt;
    }
    const product = match.product;
    if (product && !group.products.some((item) => item.id === product.id)) {
      group.products.push(product);
    }
  }
  return [...groups.values()];
}
