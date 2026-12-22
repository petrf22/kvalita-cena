import { describe, expect, it } from 'vitest';
import { unambiguousChain } from './chain-match';

describe('unambiguousChain', () => {
  const netto = { name: 'Netto', aliases: [] };
  const nettoMd = { name: 'Netto Marken-Discount', aliases: ['Netto'] };

  it('picks a chain only when no other one uses the same name', () => {
    expect(unambiguousChain('LIDL', [{ name: 'Lidl', aliases: [] }])?.name).toBe('Lidl');
    expect(unambiguousChain('Netto', [netto, nettoMd])).toBeNull();
    expect(unambiguousChain('Netto Marken-Discount', [nettoMd])).toBe(nettoMd);
    expect(unambiguousChain('Net', [netto, nettoMd])).toBeNull();
  });
});
