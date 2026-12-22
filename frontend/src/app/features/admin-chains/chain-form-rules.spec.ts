import { describe, expect, it } from 'vitest';
import { ChainFormat, ChainStatus, StoreCountQualifier } from '../../models/generated/enums';
import type { AdminChain } from '../../services/admin-chain-service';
import {
  buildChainInput,
  chainFormFrom,
  chainFormProblems,
  emptyChainForm,
} from './chain-form-rules';

const chain = {
  id: '4',
  externalId: 'cz-billa',
  name: 'Billa',
  country: 'CZ',
  category: null,
  format: ChainFormat.Supermarket,
  owner: 'REWE Group',
  status: ChainStatus.Active,
  storeCount: 0,
  storeCountQualifier: StoreCountQualifier.Exact,
  storeCountAsOf: '2026-06',
  aliases: ['Billa Plus', 'Billa stop & shop'],
  note: null,
  verified: true,
  sourceUrl: 'https://example.com',
  hidden: false,
  lockedFields: [],
} as unknown as AdminChain;

describe('chain form rules', () => {
  it('round-trips a chain without changing anything (otherwise untouched fields would get locked)', () => {
    const input = buildChainInput(chainFormFrom(chain));
    for (const [key, value] of Object.entries(input)) {
      expect(value).toEqual(chain[key as keyof AdminChain]);
    }
  });

  it('keeps an unknown store count null, not zero, and drops its details', () => {
    const input = buildChainInput({
      ...chainFormFrom(chain),
      storeCount: null,
    });
    expect(input.storeCount).toBeNull();
    expect(input.storeCountQualifier).toBeNull();
    expect(input.storeCountAsOf).toBeNull();
  });

  it('ignores an invalid date once the store count is cleared and the field is hidden', () => {
    const form = { ...chainFormFrom(chain), storeCountAsOf: '2026-13' };
    expect(chainFormProblems(form)).toEqual(['asOf']);
    expect(chainFormProblems({ ...form, storeCount: null })).toEqual([]);
  });

  it('reports what the server would reject', () => {
    expect(chainFormProblems(emptyChainForm('CZ'))).toEqual(['name']);
    expect(
      chainFormProblems({
        ...emptyChainForm('CZ'),
        name: 'X',
        storeCount: -1,
        storeCountAsOf: '2026-13',
        sourceUrl: 'javascript:alert(1)',
      }),
    ).toEqual(['storeCount', 'asOf', 'sourceUrl']);
  });
});
