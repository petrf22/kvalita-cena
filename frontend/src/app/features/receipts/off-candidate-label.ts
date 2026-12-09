import { TranslocoService } from '@jsverse/transloco';
import { ExternalProductCandidate } from '../../models/catalog';
import { FormatService } from '../../services/format-service';
import { NET_CONTENT_UOM_KEYS } from '../../shared/enum-labels';

/** Co popisek potřebuje — návrh `OFF` u řádku i výsledek hledání podle EANu nesou totéž. */
export type OffCandidateLabelSource = Pick<
  ExternalProductCandidate,
  'brandName' | 'name' | 'netContentValue' | 'netContentUom'
>;

/** Značka · název · gramáž z Open Food Facts (zboží zatím v katalogu neexistuje). */
export function offCandidateLabel(
  candidate: OffCandidateLabelSource,
  format: FormatService,
  transloco: TranslocoService,
): string {
  const netContent =
    candidate.netContentValue != null && candidate.netContentUom
      ? `${format.number(candidate.netContentValue)} ${transloco.translate(
          NET_CONTENT_UOM_KEYS[candidate.netContentUom],
        )}`
      : null;
  return [candidate.brandName, candidate.name, netContent].filter(Boolean).join(' · ');
}
