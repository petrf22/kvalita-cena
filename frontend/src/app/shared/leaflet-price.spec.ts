import { describe, expect, it } from 'vitest';
import { isUpcoming, leafletPrice, leafletPriceText } from './leaflet-price';

const money = (amount: number, currency: string) => `${amount.toFixed(2)} ${currency}`;
const multibuy = (qty: number, total: string) => `${qty} za ${total}`;

describe('cena z letáku', () => {
  it('běžná akce ukáže cenu za kus', () => {
    const source = {
      priceKind: 'PROMO',
      priceAmount: 29.9,
      multibuyQty: null,
      multibuyTotal: null,
    } as const;
    expect(leafletPrice(source)).toEqual({ qty: null, amount: 29.9 });
    expect(leafletPriceText(source, 'CZK', money, multibuy)).toBe('29.90 CZK');
  });

  it('množstevní sleva ukáže „3 za 45 Kč" ze součtu za všechny kusy', () => {
    const source = {
      priceKind: 'MULTIBUY',
      priceAmount: 45,
      multibuyQty: 3,
      multibuyTotal: 45,
    } as const;
    expect(leafletPrice(source)).toEqual({ qty: 3, amount: 45 });
    expect(leafletPriceText(source, 'CZK', money, multibuy)).toBe('3 za 45.00 CZK');
  });

  it('u rozpracované množstevní slevy bez součtu nevydává cenu za kus za součet', () => {
    const source = {
      priceKind: 'MULTIBUY',
      priceAmount: 15,
      multibuyQty: 3,
      multibuyTotal: null,
    } as const;
    expect(leafletPriceText(source, 'EUR', money, multibuy)).toBe('15.00 EUR');
  });

  it('bez ceny nic', () => {
    const source = {
      priceKind: 'CLUB_CARD',
      priceAmount: null,
      multibuyQty: null,
      multibuyTotal: null,
    } as const;
    expect(leafletPrice(source)).toBeNull();
    expect(leafletPriceText(source, 'CZK', money, multibuy)).toBeNull();
  });

  it('budoucí akce začíná až po dnešku', () => {
    expect(isUpcoming('2026-12-21', '2026-12-20')).toBe(true);
    expect(isUpcoming('2026-12-20', '2026-12-20')).toBe(false);
    expect(isUpcoming('2026-12-01', '2026-12-20')).toBe(false);
  });
});
