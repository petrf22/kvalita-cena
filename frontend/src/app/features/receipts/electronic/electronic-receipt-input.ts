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
