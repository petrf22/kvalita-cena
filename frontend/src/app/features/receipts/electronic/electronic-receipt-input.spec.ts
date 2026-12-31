import { parseElectronicReceipt } from './electronic-receipt';
import { prefilledPurchaseDate, toElectronicReceiptInput } from './electronic-receipt-input';
import { ROHLIK_ITEMS } from './rohlik-fixture';

describe('odesílaná data e-účtenky', () => {
  const receipt = parseElectronicReceipt(ROHLIK_ITEMS);
  const all = new Set(receipt.lines.keys());

  it('celý nákup nese i celkovou částku', () => {
    const input = toElectronicReceiptInput(receipt, all, receipt.purchasedAt, 'klic');
    expect(input.lines).toHaveLength(41);
    expect(input.totalAmount).toBe(3981.41);
  });

  it('vynechaná položka neodejde a neprozradí ji ani součet', () => {
    const selected = new Set([...all].filter((index) => index !== 2));
    const input = toElectronicReceiptInput(receipt, selected, receipt.purchasedAt, 'klic');
    expect(input.lines).toHaveLength(40);
    expect(JSON.stringify(input)).not.toContain('Lučina');
    expect(input.totalAmount).toBeNull();
    expect(input.otherCharges).toBeNull();
  });
});

describe('předvyplněné datum nákupu', () => {
  const noon = new Date('2026-06-02T10:00:00Z'); // poledne v Praze

  it('minulé datum nechá být, dnešní poledne posune na teď', () => {
    expect(prefilledPurchaseDate(noon, new Date('2026-06-05T08:00:00Z'))).toEqual(noon);
    const morning = new Date('2026-06-02T06:00:00Z');
    expect(prefilledPurchaseDate(noon, morning)).toEqual(morning);
  });

  it('po půlnoci v Praze je to pořád dnešek, i když v UTC ještě ne', () => {
    const afterMidnight = new Date('2026-06-01T22:30:00Z');
    expect(prefilledPurchaseDate(noon, afterMidnight)).toEqual(afterMidnight);
  });

  it('pozdější den nenabídne vůbec', () => {
    expect(prefilledPurchaseDate(noon, new Date('2026-06-01T21:30:00Z'))).toBeNull();
    expect(prefilledPurchaseDate(noon, new Date('2025-06-02T10:00:00Z'))).toBeNull();
  });
});
