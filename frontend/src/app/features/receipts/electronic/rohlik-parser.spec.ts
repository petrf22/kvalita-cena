import { NetContentUom, QuantityUnit } from '../../../models/generated/enums';
import { parseElectronicReceipt } from './electronic-receipt';
import { ElectronicReceiptError } from './electronic-receipt-model';
import type { PdfTextItem } from './pdf-text';
import { ROHLIK_ITEMS } from './rohlik-fixture';

function problemOf(items: PdfTextItem[]): string {
  try {
    parseElectronicReceipt(items);
  } catch (err) {
    if (err instanceof ElectronicReceiptError) return err.problem;
    throw err;
  }
  return 'ok';
}

function replaceText(from: string, to: string): PdfTextItem[] {
  return ROHLIK_ITEMS.map((item) => (item.text === from ? { ...item, text: to } : item));
}

describe('doklad Rohlik.cz', () => {
  const receipt = parseElectronicReceipt(ROHLIK_ITEMS);
  const line = (start: string) => receipt.lines.find((item) => item.label.startsWith(start))!;

  it('přečte všechno zboží i přes konec strany a součet sedí', () => {
    expect(receipt.lines).toHaveLength(41);
    expect(receipt.totalAmount).toBe(3981.41);
    expect(receipt.otherCharges).toBe(0);
    expect(receipt.storeIco).toBe('03024130');
    expect(receipt.purchasedAt.toISOString()).toBe('2026-06-02T10:00:00.000Z');
  });

  it('balení má cenu za kus a gramáž jako vodítko, velikost zůstává v označení', () => {
    expect(line('Lučina')).toEqual({
      label: 'Lučina cca 0.1 kg',
      labelDisplay: 'Lučina 100g',
      quantity: 2,
      quantityUnit: QuantityUnit.Pcs,
      unitPrice: 31.9,
      lineTotal: 63.8,
      netContentValue: 100,
      netContentUom: NetContentUom.G,
    });
    expect(line('Olma BIO')).toMatchObject({ netContentValue: 1, netContentUom: NetContentUom.L });
    expect(line('Mandarinky')).toMatchObject({
      netContentValue: 2.3,
      netContentUom: NetContentUom.Kg,
    });
  });

  it('„cca 1 piece" není gramáž ani součást názvu', () => {
    expect(line('Ředkvičky')).toMatchObject({ label: 'Ředkvičky, svazek', netContentValue: null });
  });

  it('vážené zboží má cenu za kg, nikdy zaplacenou částku, a označení bez váhy', () => {
    expect(line('Světničkové kuře polévková')).toMatchObject({
      label: 'Světničkové kuře polévková směs',
      quantity: 0.4541,
      quantityUnit: QuantityUnit.Kg,
      unitPrice: 57.89,
      lineTotal: 26.29,
      netContentValue: null,
    });
    // Víc kusů: 4 × 157,11 = 628,44, doklad má 628,42 — cena za kus je zaokrouhlený průměr.
    expect(line('Pirinat')).toMatchObject({
      quantity: 0.8068,
      unitPrice: 778.9,
      lineTotal: 628.42,
    });
    expect(receipt.lines.filter((item) => item.quantityUnit === QuantityUnit.Kg)).toHaveLength(7);
  });

  it('nevrátí nic o odběrateli, číslo dokladu, objednávky ani spropitné', () => {
    const output = JSON.stringify(receipt);
    for (const secret of ['Testovací', 'Vzorov', '10000', '111122223333', '4444555566', '4011']) {
      expect(output).not.toContain(secret);
    }
  });

  it('zalomený název spojí s předchozí položkou', () => {
    const items = ROHLIK_ITEMS.flatMap((item) =>
      item.text === 'Lučina cca 0.1 kg'
        ? [
            { ...item, text: 'Lučina velmi dlouhý název' },
            { ...item, y: item.y - 5.5, text: 'cca 0.1 kg' },
          ]
        : [item],
    );
    expect(parseElectronicReceipt(items).lines[2]).toMatchObject({
      label: 'Lučina velmi dlouhý název cca 0.1 kg',
      labelDisplay: 'Lučina velmi dlouhý název 100g',
    });
  });

  it('dvě velikosti téhož zboží mají různý název, podle kterého se zakládá', () => {
    const items = replaceText('Pribináček velký vanilkový cca 0.125 kg', 'Lučina cca 0.2 kg');
    const names = parseElectronicReceipt(items)
      .lines.map((item) => item.labelDisplay)
      .filter((name) => name.startsWith('Lučina'));
    expect(names).toEqual(['Lučina 100g', 'Lučina 200g']);
  });

  it('cizí text v tabulce nepřipojí k názvu zboží, doklad odmítne', () => {
    const order = 'Číslo objednávky: 4444555566';
    const nameX = 50.3;
    // Záhlaví druhé strany, i kdyby poslední položka první strany velikost neměla.
    const header = { page: 2, x: nameX, y: 750, right: 180, text: order };
    expect(problemOf([...ROHLIK_ITEMS, header])).toBe('layout');
    // Text pod hotovým názvem, moc daleko a mimo sloupec názvu.
    const lucina = ROHLIK_ITEMS.find((item) => item.text === 'Lučina cca 0.1 kg')!;
    const stray = { ...lucina, y: lucina.y - 5.5, text: order };
    expect(problemOf([...ROHLIK_ITEMS, stray])).toBe('layout');
    const unfinished = replaceText('Lučina cca 0.1 kg', 'Lučina');
    expect(problemOf([...unfinished, { ...stray, x: nameX + 20 }])).toBe('layout');
  });

  it('cizí text na stejném řádku za názvem doklad odmítne', () => {
    const lucina = ROHLIK_ITEMS.find((item) => item.text === 'Lučina cca 0.1 kg')!;
    const beside = (name: string, gap: number) => [
      ...replaceText('Lučina cca 0.1 kg', name),
      { ...lucina, x: lucina.right + gap, right: 300, text: 'Číslo objednávky: 4444555566' },
    ];
    expect(problemOf(beside('Lučina cca 0.1 kg', 20))).toBe('layout');
    // I těsně za dokončenou velikostí, a daleko za názvem bez velikosti.
    expect(problemOf(beside('Lučina cca 0.1 kg', 2))).toBe('layout');
    expect(problemOf(beside('Lučina', 20))).toBe('layout');
  });

  it('název rozdělený na navazující kusy spojí', () => {
    const items = ROHLIK_ITEMS.flatMap((item) =>
      item.text === 'Lučina cca 0.1 kg'
        ? [
            { ...item, right: item.x + 20, text: 'Lučina' },
            { ...item, x: item.x + 22, text: 'cca 0.1 kg' },
          ]
        : [item],
    );
    expect(parseElectronicReceipt(items).lines[2].label).toBe('Lučina cca 0.1 kg');
  });

  it('váhu s desetinnou čárkou čte stejně, neznámý zápis váhy odmítne', () => {
    const name = 'Světničkové kuře polévková směs';
    const withWeight = (size: string) => replaceText(`${name} cca 0.4541 kg`, `${name} ${size}`);
    expect(
      parseElectronicReceipt(withWeight('cca 0,4541 kg')).lines.find((l) => l.label === name),
    ).toMatchObject({ quantity: 0.4541, quantityUnit: QuantityUnit.Kg, unitPrice: 57.89 });
    for (const size of ['cca 454.1 g', 'cca 0.4541 l', 'cca 0.45.41 kg', 'cca 1 lb', 'cca 0 kg']) {
      expect(problemOf(withWeight(size))).toBe('layout');
    }
  });

  it('počet kusů v balení zůstává v obou názvech', () => {
    const eggs = (count: number) =>
      parseElectronicReceipt(
        replaceText('Ředkvičky, svazek cca 1 piece', `Vejce cca ${count} piece`),
      ).lines[1];
    expect(eggs(6)).toMatchObject({ label: 'Vejce cca 6 piece', labelDisplay: 'Vejce 6ks' });
    expect(eggs(10)).toMatchObject({ label: 'Vejce cca 10 piece', labelDisplay: 'Vejce 10ks' });
    expect(eggs(1)).toMatchObject({ label: 'Vejce', labelDisplay: 'Vejce' });
  });

  it('placenou dopravu započte do součtu, ale ne mezi zboží', () => {
    let changed = false;
    const items = ROHLIK_ITEMS.map((item) => {
      const inDelivery = item.page === 1 && Math.abs(item.y - 38.4) < 1 && item.right > 560;
      if (inDelivery) {
        changed = true;
        return { ...item, text: '49,00 Kč' };
      }
      return item.text === '3 981,41 Kč' ? { ...item, text: '4 030,41 Kč' } : item;
    });
    expect(changed).toBe(true);
    const paid = parseElectronicReceipt(items);
    expect(paid.otherCharges).toBe(49);
    expect(paid.lines).toHaveLength(41);
  });

  it('nesedící součet, neznámý tvar a cizí doklad odmítne', () => {
    expect(problemOf(replaceText('3 981,41 Kč', '3 981,40 Kč'))).toBe('sumMismatch');
    expect(problemOf(replaceText('Množství', 'Počet'))).toBe('layout');
    expect(problemOf(replaceText('IČ: 03024130', 'IČ: 12345678'))).toBe('unknownShop');
  });

  it('IČO Rohlíku u odběratele z cizího dokladu Rohlík neudělá', () => {
    const items = replaceText('IČ: 03024130', 'IČ: 12345678');
    const customer = ROHLIK_ITEMS.find((item) => item.text === 'Odběratel')!;
    expect(problemOf([...items, { ...customer, y: 580, text: 'IČ: 03024130' }])).toBe(
      'unknownShop',
    );
  });
});
