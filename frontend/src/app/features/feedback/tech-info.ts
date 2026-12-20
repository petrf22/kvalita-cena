import type { FeedbackTechInfoInput } from '../../models/generated/graphql';

/** Strop serveru pro `os` (`FeedbackThreadService.sanitizeTechInfo`) — delší se tam stejně ořízne. */
const MAX_OS_LENGTH = 60;

/** Podmnožina `navigator`, kterou appka čte — `userAgentData` mají jen prohlížeče nad Chromiem. */
export interface ClientNavigator {
  readonly userAgent: string;
  readonly userAgentData?: {
    readonly platform?: string;
    readonly brands?: readonly { readonly brand: string; readonly version: string }[];
  };
}

/** Výplňové značky z `userAgentData.brands` (GREASE) a podkladový engine — nejsou prohlížeč. */
const FILLER_BRAND = /not.?a.?brand|chromium/i;

const BRAND_NAMES: Record<string, string> = {
  'Google Chrome': 'Chrome',
  'Microsoft Edge': 'Edge',
};

const UA_OS: readonly [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Macintosh|Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
];

// Pořadí je podstatné: Edge, Opera i Samsung mají v UA i „Chrome/", Chrome na iOS i „Safari".
const UA_BROWSERS: readonly [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\/(\d+)/, 'Edge'],
  [/OPR\/(\d+)/, 'Opera'],
  [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
  [/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'],
  [/(?:CriOS|Chrome)\/(\d+)/, 'Chrome'],
  [/Version\/(\d+)[^ ]* (?:Mobile\/\S+ )?Safari/, 'Safari'],
];

/**
 * Zkrácený popis systému a prohlížeče pro technické údaje zpětné vazby („Windows · Chrome 131")
 * — jen systém a hlavní verze prohlížeče, nic dalšího z User-Agentu (docs/soukromi.md, „Zpětná
 * vazba": sbírá se nutné minimum a uživatel vidí PŘESNĚ, co se pošle). `null`, když z prohlížeče
 * nejde poznat nic.
 */
export function describeClient(nav: ClientNavigator): string | null {
  const os = nav.userAgentData?.platform?.trim() || matchName(nav.userAgent, UA_OS);
  const browser =
    browserFromBrands(nav.userAgentData?.brands) ?? browserFromUserAgent(nav.userAgent);
  const description = [os, browser].filter((part) => !!part).join(' · ');
  return description ? description.slice(0, MAX_OS_LENGTH) : null;
}

/**
 * Technické údaje, které appka pošle po souhlasu uživatele. Platformu (`WEB`) doplní server
 * z hlavičky požadavku, klient ji neposílá.
 */
export function buildTechInfo(
  appVersion: string,
  os: string | null,
  locale: string,
): FeedbackTechInfoInput {
  return { appVersion, os, locale };
}

function browserFromBrands(
  brands: readonly { readonly brand: string; readonly version: string }[] | undefined,
): string | null {
  if (!brands?.length) return null;
  const real = brands.find((entry) => !FILLER_BRAND.test(entry.brand));
  const chosen = real ?? brands.find((entry) => /chromium/i.test(entry.brand));
  if (!chosen) return null;
  const name = BRAND_NAMES[chosen.brand] ?? chosen.brand;
  const major = chosen.version.split('.')[0];
  return major ? `${name} ${major}` : name;
}

function browserFromUserAgent(userAgent: string): string | null {
  for (const [pattern, name] of UA_BROWSERS) {
    const match = userAgent.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return null;
}

function matchName(userAgent: string, table: readonly [RegExp, string][]): string | null {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}
