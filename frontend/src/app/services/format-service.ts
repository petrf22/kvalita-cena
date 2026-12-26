import { Injectable, inject } from '@angular/core';
import { DATE_INPUT_FORMATS, INTL_TAGS, LanguageService } from './language-service';

/**
 * Formátování čísel/měny/data podle aktuálního jazyka — přes `Intl.*`, ne Angular pipy
 * (`CurrencyPipe`/`DatePipe`/`DecimalPipe` se v projektu nepoužívají, viz `LanguageService`
 * a CLAUDE.md). Formátovače jsou memoizované podle (jazyk, měna) — vytvořit `Intl.NumberFormat`
 * není zadarmo a volá se to na každý řádek tabulky hledání.
 */
@Injectable({ providedIn: 'root' })
export class FormatService {
  private readonly language = inject(LanguageService);
  private readonly moneyFormatters = new Map<string, Intl.NumberFormat>();
  private readonly dateFormatters = new Map<string, Intl.DateTimeFormat>();
  private readonly numberFormatters = new Map<string, Intl.NumberFormat>();
  private readonly dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

  /** @param currency ISO-4217 kód z dat (docs/lokalizace.md) — chybí-li, CZK je jen nouzový fallback. */
  money(amount: number | null | undefined, currency: string | null | undefined): string {
    if (amount == null) return '—';
    return this.moneyFormatter(currency ?? 'CZK').format(amount);
  }

  /**
   * Částka z účtenky v PŮVODNÍ měně a v závorce přepočet kurzem ke dni nákupu
   * (`Receipt.conversion`): „13,89 € (337,53 Kč)". Bez kurzu jen původní částka; bez známé měny
   * číslo bez měny — vydávat ho za koruny by bylo horší. Mobil: `ui/common/ReceiptMoney.kt`.
   */
  receiptMoney(
    amount: number | null | undefined,
    currency: string | null | undefined,
    conversion?: { currency: string; rate: number } | null,
  ): string {
    if (amount == null) return '—';
    if (!currency) return this.number(amount, 2);
    const original = this.money(amount, currency);
    return conversion
      ? `${original} (${this.money(amount * conversion.rate, conversion.currency)})`
      : original;
  }

  /** Jen symbol/kód měny (např. "Kč", "€") — pro popisky typu "Cena ({{currency}})". */
  currencySymbol(currency: string | null | undefined): string {
    const code = currency ?? 'CZK';
    const part = this.moneyFormatter(code)
      .formatToParts(0)
      .find((p) => p.type === 'currency');
    return part?.value ?? code;
  }

  date(iso: string | null | undefined, style: 'short' | 'medium' | 'long' = 'medium'): string {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return this.dateFormatter(style).format(date);
  }

  /** Datum i čas bez sekund — čas nákupu z účtenky, kde na hodině záleží (stává se `observedAt`). */
  dateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const key = this.language.lang();
    let formatter = this.dateTimeFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(this.tag(), { dateStyle: 'medium', timeStyle: 'short' });
      this.dateTimeFormatters.set(key, formatter);
    }
    return formatter.format(date);
  }

  /**
   * Množství podle jazyka (desetinná čárka/tečka) — bez doplňování nul, takže „250 g" zůstane
   * „250 g" a jen skutečně desetinná hodnota se ukáže s místy („0,25 kg"). Peníze mají vlastní
   * {@link money}, kde je pevný počet míst naopak žádoucí. Výchozí tři místa odpovídají
   * `NUMERIC(12,3)` sloupce `core.product.net_content_value`.
   */
  number(value: number | null | undefined, maxDigits = 3): string {
    if (value == null) return '—';
    return this.numberFormatterFor(maxDigits).format(value);
  }

  /** date-fns tokeny pro `nz-date-picker` — `NzNativeDateAdapter` formátuje přes date-fns, ne
   *  Intl, a bez explicitního `nzFormat` má natvrdo `yyyy-MM-dd` nezávisle na jazyku. */
  dateInputFormat(): string {
    return DATE_INPUT_FORMATS[this.language.lang()];
  }

  /** `nzFormatter` pro `nz-input-number` (cena, gramáž, počet kusů) — desetinná čárka/tečka
   *  podle jazyka; bez formatteru bere komponenta jen tečku (docs/lokalizace.md). */
  readonly numberFormatter = (value: number): string => {
    if (value == null || Number.isNaN(value)) return '';
    return String(value).replace('.', this.decimalSeparator());
  };

  /** `nzParser` k {@link numberFormatter} — čárku i tečku bere shovívavě jako desetinný
   *  oddělovač bez ohledu na jazyk, aby zapsání s druhým znakem neshodilo formulář. */
  readonly numberParser = (value: string): number => {
    return parseFloat(value.replace(this.decimalSeparator(), '.').replace(',', '.'));
  };

  private decimalSeparator(): string {
    const part = new Intl.NumberFormat(this.tag())
      .formatToParts(1.1)
      .find((p) => p.type === 'decimal');
    return part?.value ?? '.';
  }

  private numberFormatterFor(maxDigits: number): Intl.NumberFormat {
    const key = `${this.language.lang()}|${maxDigits}`;
    let formatter = this.numberFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(this.tag(), { maximumFractionDigits: maxDigits });
      this.numberFormatters.set(key, formatter);
    }
    return formatter;
  }

  private moneyFormatter(currency: string): Intl.NumberFormat {
    const key = `${this.language.lang()}|${currency}`;
    let formatter = this.moneyFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(this.tag(), { style: 'currency', currency });
      this.moneyFormatters.set(key, formatter);
    }
    return formatter;
  }

  private dateFormatter(style: 'short' | 'medium' | 'long'): Intl.DateTimeFormat {
    const key = `${this.language.lang()}|${style}`;
    let formatter = this.dateFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(this.tag(), { dateStyle: style });
      this.dateFormatters.set(key, formatter);
    }
    return formatter;
  }

  private tag(): string {
    return INTL_TAGS[this.language.lang()];
  }
}
