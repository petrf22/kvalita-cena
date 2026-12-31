import { ElectronicReceipt, ElectronicReceiptError, EshopParser } from './electronic-receipt-model';
import type { PdfTextItem } from './pdf-text';
import { ROHLIK } from './rohlik-parser';

/** Další e-shop = další parser v tomhle seznamu (a jeho obchod v migraci). */
const PARSERS: EshopParser[] = [ROHLIK];

export function parseElectronicReceipt(items: PdfTextItem[]): ElectronicReceipt {
  // Odběratel může být firma s vlastním IČO, rozhoduje jen levý sloupec s dodavatelem.
  const customer = items.find((item) => item.text === 'Odběratel');
  const supplierIco = items
    .filter((item) => item.page === 1 && (!customer || item.x < customer.x - 1))
    .map((item) => /^IČO?:\s*(\d{8})$/.exec(item.text)?.[1])
    .find((ico) => ico !== undefined);
  const parser = PARSERS.find((candidate) => candidate.ico === supplierIco);
  if (!parser) throw new ElectronicReceiptError('unknownShop');
  return parser.parse(items);
}
