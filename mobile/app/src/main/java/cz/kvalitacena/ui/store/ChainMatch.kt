package cz.kvalitacena.ui.store

import cz.kvalitacena.network.RetailChain

/**
 * Řetězec podle názvu z účtenky nebo mapy — jen když je název jednoznačný. „Netto" je v Německu
 * název jedné sítě a zároveň zkrácený název jiné, pak vybírá uživatel (docs/retezce.md).
 * Webový protějšek: shared/chain-match.ts.
 */
internal fun unambiguousChain(brand: String, chains: List<RetailChain>): RetailChain? {
  fun same(value: String) = value.trim().equals(brand.trim(), ignoreCase = true)
  return chains.filter { same(it.name) || it.aliases.any(::same) }.singleOrNull()?.takeIf { same(it.name) }
}
