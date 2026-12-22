/**
 * Řetězec podle názvu z účtenky nebo mapy — jen když je název jednoznačný. „Netto" je v Německu
 * název jedné sítě a zároveň zkrácený název jiné, pak vybírá uživatel (docs/retezce.md).
 * Mobilní protějšek: ui/store/ChainMatch.kt.
 */
export function unambiguousChain<T extends { name: string; aliases: readonly string[] }>(
  brand: string,
  chains: readonly T[],
): T | null {
  const wanted = brand.trim().toLowerCase();
  const same = (value: string) => value.trim().toLowerCase() === wanted;
  const claimed = chains.filter((chain) => same(chain.name) || chain.aliases.some(same));
  return claimed.length === 1 && same(claimed[0].name) ? claimed[0] : null;
}
