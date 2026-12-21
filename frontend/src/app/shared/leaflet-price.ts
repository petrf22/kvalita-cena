import { PriceKind } from '../models/generated/enums';

/** Cena z letáku nebo oznámení — u MULTIBUY je částka součet za `multibuyQty` kusů. */
export interface LeafletPriceSource {
  priceKind: PriceKind;
  priceAmount: number | null;
  multibuyQty: number | null;
  multibuyTotal: number | null;
}

/**
 * Částka a počet kusů k zobrazení: u množstevní slevy „3 za 45 Kč" (`multibuyTotal` = součet
 * za všechny kusy), jinak cena za jeden kus/balení. Rozpracovaná množstevní sleva bez součtu
 * ukáže aspoň `priceAmount` — u položky letáku to může být cena za kus, za součet se nevydává.
 * Null, když cena chybí úplně.
 */
export function leafletPrice(
  source: LeafletPriceSource,
): { qty: number | null; amount: number } | null {
  if (
    source.priceKind === PriceKind.Multibuy &&
    source.multibuyQty != null &&
    source.multibuyTotal != null
  ) {
    return { qty: source.multibuyQty, amount: source.multibuyTotal };
  }
  return source.priceAmount == null ? null : { qty: null, amount: source.priceAmount };
}

/**
 * Text ceny pro řádek: „29,90 Kč", u množstevní slevy „3 za 45,00 Kč". Formát peněz
 * (`FormatService.money`) i větu s počtem kusů (překlad) dodá volající — do překladu jde jen
 * počet a hotová částka, nikdy kus věty (docs/lokalizace.md).
 */
export function leafletPriceText(
  source: LeafletPriceSource,
  currency: string,
  money: (amount: number, currency: string) => string,
  multibuy: (qty: number, total: string) => string,
): string | null {
  const price = leafletPrice(source);
  if (!price) return null;
  const amount = money(price.amount, currency);
  return price.qty != null ? multibuy(price.qty, amount) : amount;
}

/** Akce, která teprve začne (`validFrom` po dnešku), se označí „od …"; ISO data jdou porovnat jako text. */
export function isUpcoming(validFrom: string, today: string): boolean {
  return validFrom > today;
}
