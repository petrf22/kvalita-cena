import type { ReceiptDetail } from '../../models/catalog';
import type { StorePrefill } from '../../shared/store-form';

/** PSČ (pět číslic, rakouské čtyři) a město — stejný regex, kterým je z účtenky čte worker (tools/uctenky/profiles). */
const POSTAL_CITY = /^(\d{3}\s?\d{2}|\d{4})\s+(\D.*)$/;
/**
 * „ulice číslo, Město[, část]" bez PSČ (Billa) — ulice končí první čárkou za číslem domu, takže
 * „OC Galerie, Hlavní 5" zůstane celá ulicí. Stejný vzor má server (ReceiptMatchingService) i mobil.
 */
const STREET_CITY = /^(.*?\s\d+(?:\/\d+)?[a-z]?),\s+(\D.*)$/i;

export interface ReceiptAddress {
  street: string | null;
  postalCode: string | null;
  city: string | null;
}

/**
 * Rozloží `storeAddressRaw` zpátky na části. Server dostává od workeru jeden řetězec ve tvaru
 * `"[ulice, ]PSČ Město"`, bez vytištěného PSČ `"ulice, Město"`, případně jen `"ulice"`
 * (tools/uctenky/result.py). Mobilní protějšek:
 * mobile ui/receipt/ReceiptStorePrefill.kt.
 */
export function splitReceiptAddress(raw: string | null | undefined): ReceiptAddress {
  const text = raw?.trim();
  if (!text) return { street: null, postalCode: null, city: null };
  const comma = text.lastIndexOf(', ');
  const head = comma >= 0 ? text.slice(0, comma).trim() : null;
  const tail = comma >= 0 ? text.slice(comma + 2).trim() : text;
  const match = POSTAL_CITY.exec(tail);
  if (!match) {
    const streetCity = STREET_CITY.exec(text);
    return {
      street: streetCity?.[1].trim() ?? text,
      postalCode: null,
      city: streetCity?.[2].trim() ?? null,
    };
  }
  return { street: head || null, postalCode: match[1], city: match[2].trim() };
}

/**
 * Údaje z hlavičky účtenky pro nový obchod, ať uživatel neopisuje, co už stroj přečetl.
 * `null`, když hlavička nenese nic, čím by šlo formulář předvyplnit.
 */
export function receiptStorePrefill(
  receipt: Pick<
    ReceiptDetail,
    'storeNameRaw' | 'storeAddressRaw' | 'storeIcoRaw' | 'storeCountryRaw'
  >,
): StorePrefill | null {
  const prefill: Omit<StorePrefill, 'country'> = {
    name: receipt.storeNameRaw?.trim() || null,
    ...splitReceiptAddress(receipt.storeAddressRaw),
    ico: receipt.storeIcoRaw?.trim() || null,
  };
  // Samotná země formulář nepředvyplňuje, jen doplňuje ostatní údaje.
  return Object.values(prefill).some((part) => part != null)
    ? { ...prefill, country: receipt.storeCountryRaw ?? null }
    : null;
}
