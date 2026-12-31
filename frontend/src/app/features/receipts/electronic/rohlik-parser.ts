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
const SIZE_SUFFIX = /\s+cca\s+(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|piece)$/i;
/**
 * Velikost, která po odebrání přípony v názvu zbyla: neznámý zápis, nebo za ní stojí cizí text.
 * Závorka „(cca 350 g)" je součást názvu.
 */
const LEFTOVER_SIZE = /(?:^|\s)cca(?:\s|$)/i;
/** Balení má gramáž na nejvýš tři desetinná místa, skutečně navážený kus na čtyři („0.4541"). */
const WEIGHED_DECIMALS = 4;

/**
 * Rozteč řádků zalomeného názvu je menší než rozteč řádků tabulky (≈ 11,7 b.) — cokoli dál
 * pokračování názvu není.
 */
const MAX_WRAP_GAP = 10;

/** Mezera mezi kusy téhož názvu; samostatný text na stejném řádku stojí dál. */
const MAX_FRAGMENT_GAP = 3;

/** Řádky tabulky, které jsou v součtu, ale nejsou zboží. */
const NOT_GOODS = /^(doprava|doručení|haléřové vyrovnání|zaokrouhlení|sleva|kredit)/i;

interface Row {
  items: PdfTextItem[];
}

interface Columns {
  name: PdfTextItem;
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
      name: required(cell(header, 'Položka')),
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
  /** Poslední řádek názvu — od něj se měří, jestli další text ještě navazuje. */
  lastNameItem: PdfTextItem;
}

/**
 * Řádek jen s textem v prvním sloupci smí být pokračování zalomeného názvu, ale jen když na něj
 * prokazatelně navazuje ({@link continuesName}). Jiný text (záhlaví další strany s číslem
 * objednávky) by se jinak dostal do názvu zboží a s ním na server i do sdíleného katalogu —
 * takový doklad se odmítne.
 */
function toEntries(rows: Row[], columns: Columns): Entry[] {
  const entries: Entry[] = [];
  for (const row of rows) {
    // Tabulka na další straně může hlavičku zopakovat.
    if (cell(row, 'Položka') && cell(row, 'Množství')) continue;
    const name = row.items.filter((item) => item.x < columns.quantity.x - 1);
    const values = row.items.filter((item) => item.x >= columns.quantity.x - 1);
    const text = name.map((item) => item.text);
    if (values.length > 0 && text.length > 0) {
      if (!isNameText(name, columns)) throw new ElectronicReceiptError('layout');
      entries.push({ items: values, name: text, lastNameItem: name[0] });
    } else if (values.length === 0 && continuesName(entries.at(-1), name, columns)) {
      entries.at(-1)!.name.push(...text);
      entries.at(-1)!.lastNameItem = name[0];
    } else {
      throw new ElectronicReceiptError('layout');
    }
  }
  return entries;
}

function continuesName(
  previous: Entry | undefined,
  name: PdfTextItem[],
  columns: Columns,
): previous is Entry {
  if (!previous || !isNameText(name, columns)) return false;
  // Velikost stojí vždy na konci názvu — za ní už pokračovat nemůže.
  if (SIZE_SUFFIX.test(previous.name.join(' '))) return false;
  const last = previous.lastNameItem;
  return last.page === name[0].page && last.y - name[0].y <= MAX_WRAP_GAP;
}

/** Text začíná ve sloupci názvu a všechny jeho kusy na sebe navazují. */
function isNameText(items: PdfTextItem[], columns: Columns): boolean {
  if (items.length === 0 || Math.abs(items[0].x - columns.name.x) > 1) return false;
  return items.every((item, i) => i === 0 || item.x - items[i - 1].right <= MAX_FRAGMENT_GAP);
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
  if (count <= 0 || LEFTOVER_SIZE.test(display)) throw new ElectronicReceiptError('layout');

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
  const size = suffix?.[1].replace(',', '.') ?? '1';
  const sizeUnit = suffix?.[2].toLowerCase() ?? 'piece';
  const decimals = size.split('.')[1]?.length ?? 0;
  const weighed = decimals >= WEIGHED_DECIMALS;
  // Navážené zboží známe jen v kg. Jiný zápis by prošel jako balení se zaplacenou částkou místo
  // ceny za kg, a součet by přitom seděl.
  if (Number(size) <= 0 || (sizeUnit !== 'kg' && weighed)) {
    throw new ElectronicReceiptError('layout');
  }
  if (decimals > 0 && ['g', 'ml', 'piece'].includes(sizeUnit)) {
    throw new ElectronicReceiptError('layout');
  }
  if (weighed) {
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
  const content = netContent(Number(size), sizeUnit);
  const singlePiece = sizeUnit === 'piece' && Number(size) === 1;
  return {
    ...base,
    // Velikost zůstává v označení i v názvu: podle označení se učí párování, podle názvu se
    // hledá zboží z účtenky. Bez ní by dvě velikosti skončily u jednoho zboží.
    label: singlePiece ? display : name,
    labelDisplay:
      sizeUnit === 'piece' && !singlePiece ? `${display} ${size}ks` : withSize(display, content),
    quantity: count,
    quantityUnit: QuantityUnit.Pcs,
    unitPrice: unitPrice / 100,
    ...content,
  };
}

/** „Lučina" + 100 G → „Lučina 100g", ve tvaru čitelných názvů workeru (tools/uctenky/pretty.py). */
function withSize(name: string, { netContentValue, netContentUom }: NetContent): string {
  if (netContentValue === null || netContentUom === null) return name;
  const unit = { G: 'g', KG: 'kg', ML: 'ml', L: 'l', PCS: 'ks' }[netContentUom];
  return `${name} ${String(netContentValue).replace('.', ',')}${unit}`;
}

type NetContent = Pick<ElectronicLine, 'netContentValue' | 'netContentUom'>;

function netContent(value: number, unit: string): NetContent {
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
