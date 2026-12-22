import { ChainStatus } from '../../models/generated/enums';
import type { ChainCategory, ChainFormat, StoreCountQualifier } from '../../models/generated/enums';
import type { RetailChainInput } from '../../models/generated/graphql';
import type { AdminChain } from '../../services/admin-chain-service';

/** Formulář řetězce — převod na `RetailChainInput` a kontrola, co by server odmítl (`CHAIN_INVALID`). */
export interface ChainForm {
  country: string;
  name: string;
  category: ChainCategory | null;
  format: ChainFormat | null;
  owner: string;
  status: ChainStatus;
  storeCount: number | null;
  storeCountQualifier: StoreCountQualifier | null;
  storeCountAsOf: string;
  /** Jeden název na řádek. */
  aliases: string;
  note: string;
  verified: boolean;
  sourceUrl: string;
}

export type ChainProblem = 'name' | 'storeCount' | 'asOf' | 'aliases' | 'sourceUrl';

// Hranice ze serveru (RetailChainAdminService.toChain).
export const CHAIN_NAME_MAX = 120;
export const CHAIN_NOTE_MAX = 2000;
export const CHAIN_URL_MAX = 500;
export const CHAIN_ALIASES_MAX = 30;

const AS_OF = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export function emptyChainForm(country: string): ChainForm {
  return {
    country,
    name: '',
    category: null,
    format: null,
    owner: '',
    status: ChainStatus.Active,
    storeCount: null,
    storeCountQualifier: null,
    storeCountAsOf: '',
    aliases: '',
    note: '',
    verified: false,
    sourceUrl: '',
  };
}

export function chainFormFrom(chain: AdminChain): ChainForm {
  return {
    country: chain.country,
    name: chain.name,
    category: chain.category ?? null,
    format: chain.format ?? null,
    owner: chain.owner ?? '',
    status: chain.status,
    storeCount: chain.storeCount ?? null,
    storeCountQualifier: chain.storeCountQualifier ?? null,
    storeCountAsOf: chain.storeCountAsOf ?? '',
    aliases: chain.aliases.join('\n'),
    note: chain.note ?? '',
    verified: chain.verified,
    sourceUrl: chain.sourceUrl ?? '',
  };
}

export function parseAliases(value: string): string[] {
  return [
    ...new Set(
      value
        .split('\n')
        .map((alias) => alias.trim())
        .filter(Boolean),
    ),
  ];
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function chainFormProblems(form: ChainForm): ChainProblem[] {
  const problems: ChainProblem[] = [];
  if (!form.name.trim()) problems.push('name');
  const count = form.storeCount;
  if (count != null && (!Number.isInteger(count) || count < 0)) problems.push('storeCount');
  // Bez počtu je datum v šabloně skryté a neposílá se.
  if (count != null && form.storeCountAsOf.trim() && !AS_OF.test(form.storeCountAsOf.trim()))
    problems.push('asOf');
  const aliases = parseAliases(form.aliases);
  if (aliases.length > CHAIN_ALIASES_MAX || aliases.some((a) => a.length > CHAIN_NAME_MAX)) {
    problems.push('aliases');
  }
  if (form.sourceUrl.trim() && !isWebUrl(form.sourceUrl.trim())) problems.push('sourceUrl');
  return problems;
}

/** Prázdný počet prodejen se posílá jako `null` (nezjištěno), nikdy jako nula. */
export function buildChainInput(form: ChainForm): RetailChainInput {
  const text = (value: string) => value.trim() || null;
  const counted = form.storeCount != null;
  return {
    name: form.name.trim(),
    category: form.category,
    format: form.format,
    owner: text(form.owner),
    status: form.status,
    storeCount: form.storeCount,
    storeCountQualifier: counted ? form.storeCountQualifier : null,
    storeCountAsOf: counted ? text(form.storeCountAsOf) : null,
    aliases: parseAliases(form.aliases),
    note: text(form.note),
    verified: form.verified,
    sourceUrl: text(form.sourceUrl),
  };
}
