import { parseElectronicReceipt } from './electronic-receipt';
import { toElectronicReceiptInput } from './electronic-receipt-input';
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
