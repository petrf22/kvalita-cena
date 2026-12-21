import { PriceKind, QuantityBasis, UnitBase } from '../models/generated/enums';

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

/** Jednotka u ceny z letáku: za kg, za litr, nebo za kus (jen jednotková cena MULTIBUY). */
export type AnnouncementUnit = 'KG' | 'L' | 'PIECE';

export interface AnnouncementUnitSource {
  priceKind: PriceKind;
  quantityBasis: QuantityBasis;
  multibuyQty: number | null;
  unitPrice: number | null;
}

function isMultibuy(source: AnnouncementUnitSource): boolean {
  return source.priceKind === PriceKind.Multibuy && (source.multibuyQty ?? 0) > 1;
}

function basisUnit(basis: QuantityBasis): AnnouncementUnit | null {
  if (basis === QuantityBasis.PerKg) return 'KG';
  if (basis === QuantityBasis.PerL) return 'L';
  return null;
}

/**
 * Jednotka akční ceny: váhové zboží (PER_KG/PER_L) má na cenovce cenu za kg/l. Množstevní
 * sleva ukazuje součet za kusy, ta jednotku nemá. Stejně jako mobil (`announcementDisplay`).
 */
export function announcementPriceUnit(source: AnnouncementUnitSource): AnnouncementUnit | null {
  return isMultibuy(source) ? null : basisUnit(source.quantityBasis);
}

/**
 * Jednotka jednotkové ceny, nebo null, když by jen opakovala cenu z letáku (mobil:
 * `announcementUnitPriceUnit`):
 *
 * - váhové zboží má cenu za kg/l přímo na cenovce;
 * - zboží bez gramáže (`unitBase` COUNT) má `net_content_base` = 1, jednotková cena je cena za
 *   balení — kromě MULTIBUY, kde se gramáž násobí počtem kusů a vyjde cena za kus.
 *
 * Jednotka se bere z AKTUÁLNÍ `unitBase` zboží, jednotková cena ze snapshotu gramáže při
 * schválení. Rozejdou se jen po změně veličiny zboží — vzácné, server snapshot nepřepisuje.
 */
export function announcementUnitPriceUnit(
  source: AnnouncementUnitSource,
  productUnitBase: UnitBase | null,
): AnnouncementUnit | null {
  if (source.unitPrice == null || basisUnit(source.quantityBasis) != null) return null;
  if (productUnitBase === UnitBase.Mass) return 'KG';
  if (productUnitBase === UnitBase.Volume) return 'L';
  return isMultibuy(source) ? 'PIECE' : null;
}
