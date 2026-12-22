import type { LeafletSource, LeafletSourceInput } from '../../models/catalog';
import { LeafletFetchKind } from '../../models/generated/enums';
import type { ChainChoice } from '../../shared/chain-select';

/**
 * Formulář zdroje akčních letáků (docs/letaky.md, „Zdroje letáků") — převod ze zdroje a na
 * `LeafletSourceInput` a kontrola, co by server odmítl (`LEAFLET_SOURCE_INVALID`). Klientská
 * kontrola regexu je jen orientační: agent ho vyhodnocuje v Javě, kde se syntaxe v detailech liší.
 */
export interface LeafletSourceForm {
  chain: ChainChoice | null;
  name: string;
  fetchKind: LeafletFetchKind;
  url: string;
  linkPattern: string;
  enabled: boolean;
  checkIntervalHours: number | null;
  termsNote: string;
  /** Hostitelé mimo doménu zdroje (CDN), oddělení čárkou nebo novým řádkem. */
  allowedHosts: string;
}

// Hranice ze serveru (LeafletSourceAdminService.apply).
export const SOURCE_NAME_MAX = 120;
export const SOURCE_URL_MAX = 1000;
export const SOURCE_PATTERN_MAX = 500;
export const SOURCE_TERMS_MAX = 1000;
export const SOURCE_HOSTS_MAX = 10;
export const SOURCE_INTERVAL_MIN = 1;
export const SOURCE_INTERVAL_MAX = 720;
/** Výchozí interval kontroly — leták se mění zhruba jednou týdně, denní kontrola stačí. */
export const SOURCE_INTERVAL_DEFAULT = 24;

export const LEAFLET_FETCH_KINDS: readonly LeafletFetchKind[] = [
  LeafletFetchKind.DirectPdf,
  LeafletFetchKind.IndexPage,
];

export type LeafletSourceProblem = 'chain' | 'name' | 'url' | 'interval' | 'pattern' | 'hosts';

/** Holé doménové jméno jako na serveru (LeafletSourceAdminService.HOST) — žádná IP ani localhost. */
const HOST = /^(?=.*[a-z])([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Nový zdroj je vypnutý — zapíná se až po ověření podmínek užití webu řetězce. */
export function emptySourceForm(): LeafletSourceForm {
  return {
    chain: null,
    name: '',
    fetchKind: LeafletFetchKind.DirectPdf,
    url: '',
    linkPattern: '',
    enabled: false,
    checkIntervalHours: SOURCE_INTERVAL_DEFAULT,
    termsNote: '',
    allowedHosts: '',
  };
}

export function sourceFormFrom(source: LeafletSource): LeafletSourceForm {
  return {
    chain: { id: source.chain.id, name: source.chain.name, country: source.chain.country },
    name: source.name,
    fetchKind: source.fetchKind,
    url: source.url,
    linkPattern: source.linkPattern ?? '',
    enabled: source.enabled,
    checkIntervalHours: source.checkIntervalHours,
    termsNote: source.termsNote ?? '',
    allowedHosts: source.allowedHosts.join('\n'),
  };
}

/** Adresa musí být https s hostitelem a bez přihlašovacích údajů — stejně jako na serveru. */
export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && url.hostname !== '' && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Hostitelé z pole formuláře — malými písmeny, bez prázdných a bez tečky na konci. */
export function parseAllowedHosts(value: string): string[] {
  const hosts = value
    .split(/[\s,]+/)
    .map((host) => host.trim().toLowerCase().replace(/\.$/, ''))
    .filter((host) => host !== '');
  return [...new Set(hosts)];
}

function isValidPattern(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

export function sourceFormProblems(form: LeafletSourceForm): LeafletSourceProblem[] {
  const problems: LeafletSourceProblem[] = [];
  if (!form.chain) problems.push('chain');
  if (form.name.trim() === '') problems.push('name');
  if (!isHttpsUrl(form.url)) problems.push('url');
  const hours = form.checkIntervalHours;
  if (
    hours == null ||
    !Number.isInteger(hours) ||
    hours < SOURCE_INTERVAL_MIN ||
    hours > SOURCE_INTERVAL_MAX
  ) {
    problems.push('interval');
  }
  if (
    form.fetchKind === LeafletFetchKind.IndexPage &&
    (form.linkPattern.trim() === '' || !isValidPattern(form.linkPattern.trim()))
  ) {
    problems.push('pattern');
  }
  const hosts = parseAllowedHosts(form.allowedHosts);
  if (
    hosts.length > SOURCE_HOSTS_MAX ||
    hosts.some((host) => host.length > 253 || !HOST.test(host))
  ) {
    problems.push('hosts');
  }
  return problems;
}

/** Regex odkazů má smysl jen u stránky s odkazy — u stálé URL se neposílá. */
export function buildSourceInput(form: LeafletSourceForm): LeafletSourceInput {
  const termsNote = form.termsNote.trim();
  return {
    chainId: form.chain?.id ?? '',
    name: form.name.trim(),
    fetchKind: form.fetchKind,
    url: form.url.trim(),
    linkPattern:
      form.fetchKind === LeafletFetchKind.IndexPage ? form.linkPattern.trim() || null : null,
    enabled: form.enabled,
    checkIntervalHours: form.checkIntervalHours ?? SOURCE_INTERVAL_DEFAULT,
    termsNote: termsNote === '' ? null : termsNote,
    allowedHosts: parseAllowedHosts(form.allowedHosts),
  };
}
