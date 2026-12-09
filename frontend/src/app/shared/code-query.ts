import { isGlobalGtin, isValidGtin } from './gtin';

/**
 * Co uživatel napsal (nebo naskenoval) do hledání zboží:
 * - `ean` — globální čárový kód (`isGlobalGtin`): hledá se podle kódu v katalogu a Open Food
 *   Facts (`productLookupByCode`) a při založení zboží se kód propíše do formuláře,
 * - `scale` — platný GTIN s omezeným oběhem (etiketa z váhy v obchodě, 2…): platí jen v řetězci,
 *   který ji vytiskl, a nese cenu/hmotnost balení, takže podle ní hledat nejde
 *   (`docs/rozvoj.md`, „Hledání podle kódu z váhy"),
 * - `text` — všechno ostatní, hledá se podle názvu.
 */
export type CodeQuery = { kind: 'ean'; code: string } | { kind: 'scale' } | { kind: 'text' };

export function classifyCodeQuery(query: string): CodeQuery {
  const trimmed = query.trim();
  if (isGlobalGtin(trimmed)) return { kind: 'ean', code: trimmed };
  if (isValidGtin(trimmed)) return { kind: 'scale' };
  return { kind: 'text' };
}
