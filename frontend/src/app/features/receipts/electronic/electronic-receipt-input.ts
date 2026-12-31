import type { ElectronicReceiptInput } from '../../../models/generated/graphql';
import type { ElectronicReceipt } from './electronic-receipt-model';

/**
 * Co z dokladu odejde na server. Pole se vyjmenovávají, ne kopírují, ať se nové pole parseru
 * neodešle samo. Když uživatel některou položku vynechal, vynechá se i celkem a poplatky —
 * součet by neseděl a rozdíl by prozradil cenu vynechané položky.
 */
export function toElectronicReceiptInput(
  receipt: ElectronicReceipt,
  selected: ReadonlySet<number>,
  purchasedAt: Date,
  clientUploadId: string,
): ElectronicReceiptInput {
  const complete = selected.size === receipt.lines.length;
  return {
    clientUploadId,
    storeName: receipt.storeName,
    storeIco: receipt.storeIco,
    storeCountry: receipt.storeCountry,
    currency: receipt.currency,
    purchasedAt: purchasedAt.toISOString(),
    totalAmount: complete ? receipt.totalAmount : null,
    otherCharges: complete ? receipt.otherCharges : null,
    lines: receipt.lines
      .filter((_, index) => selected.has(index))
      .map((line) => ({
        label: line.label,
        labelDisplay: line.labelDisplay,
        quantity: line.quantity,
        quantityUnit: line.quantityUnit,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        netContentValue: line.netContentValue,
        netContentUom: line.netContentUom,
      })),
  };
}

/**
 * Předvyplněné datum nákupu. U dnešního dokladu dopoledne by poledne bylo v budoucnosti, proto
 * se posune na teď. Doklad s pozdějším dnem vrátí `null` — datum musí opravit uživatel, tiše
 * nabídnout dnešek by chybné datum schovalo i před kontrolou serveru.
 */
export function prefilledPurchaseDate(purchasedAt: Date, now: Date): Date | null {
  if (purchasedAt.getTime() <= now.getTime()) return purchasedAt;
  return pragueDay(purchasedAt) === pragueDay(now) ? now : null;
}

function pragueDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Prague',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
