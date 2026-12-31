import { NetContentUom, QuantityUnit } from '../../../models/generated/enums';
import {
  ElectronicLine,
  ElectronicReceipt,
  ElectronicReceiptError,
  type EshopParser,
} from './electronic-receipt-model';
import type { PdfTextItem } from './pdf-text';

/** Kusy textu téhož řádku mají v PDF stejné `y`, tolerance je jen na zaokrouhlení. */
const ROW_TOLERANCE = 2;

/** Doklad tiskne za názvem „cca 0.25 kg" / „cca 1 piece". */
const SIZE_SUFFIX = /\s+cca\s+(\d+(?:\.\d+)?)\s*(kg|g|ml|l|piece)$/i;
/** Balení má gramáž na nejvýš tři desetinná místa, skutečně navážený kus na čtyři („0.4541"). */
const WEIGHED_DECIMALS = 4;

/** Řádky tabulky, které jsou v součtu, ale nejsou zboží. */
const NOT_GOODS = /^(doprava|doručení|haléřové vyrovnání|zaokrouhlení|sleva|kredit)/i;

interface Row {
  items: PdfTextItem[];
}

interface Columns {
  quantity: PdfTextItem;
  unitPrice: PdfTextItem;
  total: PdfTextItem;
}

/**
 * Daňový doklad Rohlik.cz (VELKÁ PECKA s.r.o.). Čte se podle poloh sloupců z hlavičky tabulky,
 * částky jsou zarovnané doprava. Neznámý tvar je chyba, ne tiše vynechaný řádek — a nakonec
 * musí součet položek sedět na „Cena celkem".
 */
export const ROHLIK: EshopParser = {
  ico: '03024130',

  parse(items: PdfTextItem[]): ElectronicReceipt {
    const rows = toRows(items);
    const headerIndex = rows.findIndex((row) => cell(row, 'Položka') && cell(row, 'Množství'));
    const totalIndex = rows.findIndex((row) => row.items[0].text === 'Cena celkem');
    const header = rows[headerIndex];
    if (!header || totalIndex < headerIndex) throw new ElectronicReceiptError('layout');
    const columns: Columns = {
      quantity: required(cell(header, 'Množství')),
      unitPrice: required(cell(header, 'Cena za jed. vč. DPH')),
      total: required(cell(header, 'Cena vč. DPH')),
    };

    const lines: ElectronicLine[] = [];
    let otherCharges = 0;
    for (const entry of toEntries(rows.slice(headerIndex + 1, totalIndex), columns)) {
      const total = moneyAt(entry, columns.total);
      const name = entry.name.join(' ').replace(/\s+/g, ' ');
      if (NOT_GOODS.test(name) || total < 0) {
        otherCharges += total;
        continue;
      }
      lines.push(toLine(name, entry, columns, total));
    }

    const totalAmount = moneyAt(rows[totalIndex], columns.total);
    const computed = lines.reduce((sum, line) => sum + toCents(line.lineTotal), otherCharges);
    if (lines.length === 0) throw new ElectronicReceiptError('layout');
    if (computed !== totalAmount) throw new ElectronicReceiptError('sumMismatch');
    return {
      storeName: 'Rohlík.cz',
      storeIco: ROHLIK.ico,
      storeCountry: 'CZ',
      currency: 'CZK',
      purchasedAt: purchaseDate(rows),
      totalAmount: totalAmount / 100,
      otherCharges: otherCharges / 100,
      lines,
    };
  },
};

function toRows(items: PdfTextItem[]): Row[] {
  const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  for (const item of sorted) {
    const first = rows.at(-1)?.items[0];
    if (first && first.page === item.page && Math.abs(first.y - item.y) <= ROW_TOLERANCE) {
      rows.at(-1)!.items.push(item);
    } else {
      rows.push({ items: [item] });
    }
  }
  rows.forEach((row) => row.items.sort((a, b) => a.x - b.x));
  return rows;
}

interface Entry extends Row {
  name: string[];
}

/** Řádek jen s textem v prvním sloupci je pokračování zalomeného názvu předchozí položky. */
function toEntries(rows: Row[], columns: Columns): Entry[] {
  const entries: Entry[] = [];
  for (const row of rows) {
    // Tabulka na další straně může hlavičku zopakovat.
    if (cell(row, 'Položka') && cell(row, 'Množství')) continue;
    const name = row.items.filter((item) => item.x < columns.quantity.x - 1);
    const values = row.items.filter((item) => item.x >= columns.quantity.x - 1);
    const text = name.map((item) => item.text);
    if (values.length > 0 && text.length > 0) {
      entries.push({ items: values, name: text });
    } else if (values.length === 0 && entries.length > 0) {
      entries.at(-1)!.name.push(...text);
    } else {
      throw new ElectronicReceiptError('layout');
    }
  }
  return entries;
}

function toLine(name: string, entry: Entry, columns: Columns, total: number): ElectronicLine {
  const quantityItems = entry.items.filter((item) => item.right <= columns.unitPrice.x);
  const quantityMatch = /^(\d+(?:[.,]\d+)?)\s*(ks|kg|l)$/i.exec(
    quantityItems.map((item) => item.text).join(' '),
  );
  if (!quantityMatch) throw new ElectronicReceiptError('layout');
  const count = Number(quantityMatch[1].replace(',', '.'));
  const unit = quantityMatch[2].toLowerCase();
  const unitPrice = moneyAt(entry, columns.unitPrice);

  const suffix = SIZE_SUFFIX.exec(name);
  const display = suffix ? name.slice(0, suffix.index) : name;
  const base = { labelDisplay: display, lineTotal: total / 100 };
  if (count <= 0) throw new ElectronicReceiptError('layout');

  if (unit !== 'ks') {
    return {
      ...base,
      label: display,
      quantity: count,
      quantityUnit: unit === 'kg' ? QuantityUnit.Kg : QuantityUnit.L,
      unitPrice: unitPrice / 100,
      netContentValue: null,
      netContentUom: null,
    };
  }
  const size = suffix?.[1] ?? '';
  const sizeUnit = suffix?.[2].toLowerCase() ?? 'piece';
  if (sizeUnit === 'kg' && (size.split('.')[1]?.length ?? 0) >= WEIGHED_DECIMALS) {
    // Vážené zboží: cena za kg ze zaplacené částky. Váha do označení nepatří, jinak by každé
    // vážení bylo pro párování nové zboží. Cena za kus je u víc kusů jen zaokrouhlený průměr.
    const weight = Number((count * Number(size)).toFixed(4));
    if (Math.abs(unitPrice * count - total) > count) throw new ElectronicReceiptError('layout');
    return {
      ...base,
      label: display,
      quantity: weight,
      quantityUnit: QuantityUnit.Kg,
      unitPrice: Math.round(total / weight) / 100,
      netContentValue: null,
      netContentUom: null,
    };
  }
  if (Math.abs(unitPrice * count - total) > count) throw new ElectronicReceiptError('layout');
  return {
    ...base,
    // Gramáž v označení zůstává — dvě velikosti téhož zboží se nesmí naučit jako jedno.
    label: sizeUnit === 'piece' ? display : name,
    quantity: count,
    quantityUnit: QuantityUnit.Pcs,
    unitPrice: unitPrice / 100,
    ...netContent(Number(size), sizeUnit),
  };
}

function netContent(
  value: number,
  unit: string,
): Pick<ElectronicLine, 'netContentValue' | 'netContentUom'> {
  const small = value < 1;
  const inThousandths = Math.round(value * 1000);
  switch (unit) {
    case 'kg':
      return small
        ? { netContentValue: inThousandths, netContentUom: NetContentUom.G }
        : { netContentValue: value, netContentUom: NetContentUom.Kg };
    case 'l':
      return small
        ? { netContentValue: inThousandths, netContentUom: NetContentUom.Ml }
        : { netContentValue: value, netContentUom: NetContentUom.L };
    case 'g':
      return { netContentValue: value, netContentUom: NetContentUom.G };
    case 'ml':
      return { netContentValue: value, netContentUom: NetContentUom.Ml };
    default:
      return { netContentValue: null, netContentUom: null };
  }
}

/** Datum zdanitelného plnění v poledne českého času — čas nákupu doklad netiskne. */
function purchaseDate(rows: Row[]): Date {
  for (const row of rows) {
    const text = row.items.map((item) => item.text).join(' ');
    const match = /Datum zdanitelného plnění:\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(text);
    if (!match) continue;
    const noonUtc = new Date(
      Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), 12),
    );
    const pragueHour = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Europe/Prague',
      }).format(noonUtc),
    );
    return new Date(noonUtc.getTime() - (pragueHour - 12) * 3_600_000);
  }
  throw new ElectronicReceiptError('layout');
}

function cell(row: Row, text: string): PdfTextItem | undefined {
  return row.items.find((item) => item.text === text);
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new ElectronicReceiptError('layout');
  return value;
}

/** Částka v haléřích ze sloupce — čísla mají pravý okraj pod pravým okrajem hlavičky. */
function moneyAt(row: Row, column: PdfTextItem): number {
  const item = row.items.find((candidate) => Math.abs(candidate.right - column.right) <= 4);
  const match = /^([-−]?)(\d[\d\s]*),(\d{2})\s*Kč$/.exec(item?.text ?? '');
  if (!match) throw new ElectronicReceiptError('layout');
  const cents = Number(match[2].replace(/\s/g, '') + match[3]);
  return match[1] && cents ? -cents : cents;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}
