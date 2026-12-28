import { describe, expect, it } from 'vitest';
import { receiptStorePrefill, splitReceiptAddress } from './receipt-store-prefill';

describe('splitReceiptAddress', () => {
  it('rozloží ulici, PSČ a město', () => {
    expect(splitReceiptAddress('Nádražní 1, 100 00 Vzorov')).toEqual({
      street: 'Nádražní 1',
      postalCode: '100 00',
      city: 'Vzorov',
    });
  });

  it('PSČ bez mezery', () => {
    expect(splitReceiptAddress('Nádražní 1, 10000 Vzorov').postalCode).toBe('10000');
  });

  it('rakouské PSČ má čtyři číslice', () => {
    expect(splitReceiptAddress('Ring 1, 1010 Wien')).toEqual({
      street: 'Ring 1',
      postalCode: '1010',
      city: 'Wien',
    });
  });

  it('jen PSČ s městem', () => {
    expect(splitReceiptAddress('100 00 Praha 10')).toEqual({
      street: null,
      postalCode: '100 00',
      city: 'Praha 10',
    });
  });

  it('jen ulice, když parser PSČ nenašel', () => {
    expect(splitReceiptAddress('Nádražní 1')).toEqual({
      street: 'Nádražní 1',
      postalCode: null,
      city: null,
    });
  });

  it('čárka v ulici se nerozdělí', () => {
    expect(splitReceiptAddress('OC Galerie, Hlavní 5, 602 00 Brno')).toEqual({
      street: 'OC Galerie, Hlavní 5',
      postalCode: '602 00',
      city: 'Brno',
    });
    expect(splitReceiptAddress('OC Galerie, Hlavní 5').street).toBe('OC Galerie, Hlavní 5');
  });

  it('ulice s číslem a město bez PSČ', () => {
    expect(splitReceiptAddress('Hlavní 12, Vzorov')).toEqual({
      street: 'Hlavní 12',
      postalCode: null,
      city: 'Vzorov',
    });
    expect(splitReceiptAddress('Hlavní 12/3a, Praha 4').city).toBe('Praha 4');
  });

  it('adresa z Billy velkými písmeny a bez PSČ', () => {
    expect(splitReceiptAddress('HUSOVA 1058, JIČIN')).toEqual({
      street: 'HUSOVA 1058',
      postalCode: null,
      city: 'JIČIN',
    });
  });

  it('městská část bez PSČ patří k městu, ne k ulici', () => {
    expect(splitReceiptAddress('HLAVNÍ 12, PRAHA 4, NUSLE')).toEqual({
      street: 'HLAVNÍ 12',
      postalCode: null,
      city: 'PRAHA 4, NUSLE',
    });
  });

  it('prázdná adresa', () => {
    const empty = { street: null, postalCode: null, city: null };
    expect(splitReceiptAddress(null)).toEqual(empty);
    expect(splitReceiptAddress('  ')).toEqual(empty);
  });
});

describe('receiptStorePrefill', () => {
  it('převezme zemi, ale sama země k předvyplnění nestačí', () => {
    const header = { storeNameRaw: null, storeAddressRaw: null, storeIcoRaw: null };
    expect(receiptStorePrefill({ ...header, storeCountryRaw: 'SK' })).toBeNull();
    expect(
      receiptStorePrefill({ ...header, storeNameRaw: 'Potraviny', storeCountryRaw: 'SK' })?.country,
    ).toBe('SK');
  });

  it('vezme celou hlavičku', () => {
    expect(
      receiptStorePrefill({
        storeNameRaw: ' albert ',
        storeAddressRaw: 'Nádražní 1, 100 00 Vzorov',
        storeIcoRaw: '12345678',
        storeCountryRaw: null,
      }),
    ).toEqual({
      name: 'albert',
      street: 'Nádražní 1',
      postalCode: '100 00',
      city: 'Vzorov',
      ico: '12345678',
      country: null,
    });
  });

  it('bez hlavičky není čím předvyplnit', () => {
    expect(
      receiptStorePrefill({
        storeNameRaw: null,
        storeAddressRaw: null,
        storeIcoRaw: null,
        storeCountryRaw: null,
      }),
    ).toBeNull();
    expect(
      receiptStorePrefill({
        storeNameRaw: ' ',
        storeAddressRaw: '',
        storeIcoRaw: ' ',
        storeCountryRaw: null,
      }),
    ).toBeNull();
  });
});
