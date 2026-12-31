import { NetContentUom, QuantityUnit } from '../../../models/generated/enums';
import type { PdfTextItem } from './pdf-text';

/** Řádek zboží přečtený z dokladu — tvar `ElectronicReceiptLineInput`. */
export interface ElectronicLine {
  /** Označení pro učení párování; u váženého zboží bez váhy konkrétního kusu. */
  label: string;
  labelDisplay: string;
  quantity: number;
  quantityUnit: QuantityUnit;
  /** Za kus, u KG/L za kg/l — nikdy zaplacená částka. */
  unitPrice: number;
  lineTotal: number;
  netContentValue: number | null;
  netContentUom: NetContentUom | null;
}

/**
 * Doklad přečtený v zařízení. Odběratel, číslo dokladu, objednávky ani spropitné tu záměrně
 * nemají pole: co parser nevrátí, nejde omylem odeslat (docs/soukromi.md).
 */
export interface ElectronicReceipt {
  storeName: string;
  storeIco: string;
  storeCountry: string;
  currency: string;
  purchasedAt: Date;
  totalAmount: number;
  /** Doprava, zaokrouhlení, slevy na celý nákup — v součtu jsou, zboží to není. */
  otherCharges: number;
  lines: ElectronicLine[];
}

export interface EshopParser {
  /** IČO dodavatele, podle kterého se doklad pozná. */
  ico: string;
  parse(items: PdfTextItem[]): ElectronicReceipt;
}

export type ElectronicReceiptProblem = 'unknownShop' | 'layout' | 'sumMismatch';

export class ElectronicReceiptError extends Error {
  constructor(readonly problem: ElectronicReceiptProblem) {
    super(problem);
  }
}
