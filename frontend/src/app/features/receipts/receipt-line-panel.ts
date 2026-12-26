import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { ProductSummary, ReceiptDetail, ReceiptLine } from '../../models/catalog';
import { FormatService } from '../../services/format-service';
import { badgeFromNotices } from '../../shared/notice-display';
import { ProductThumb } from '../../shared/product-thumb';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import { OffCandidateLabelSource, offCandidateLabel } from './off-candidate-label';
import { ReceiptLineMatch } from './receipt-line-match';
import { isLineGuess, isLineOffSuggestion, lineGtin, lineRawLabel } from './receipt-status';

/**
 * Obsah panelu jednoho řádku účtenky (modál v detailu) — výchozí akce po kliknutí na řádek
 * a zároveň krok průvodce „Doplnit nerozpoznané". Ukazuje jen to, co řádek potřebuje:
 * - appka zboží nezná → hledání (`app-receipt-line-match`), založení nového a „Není zboží",
 * - návrh nebo odhad → navržené zboží s „Ano, je to ono" a „Jiné zboží",
 * - návrh z Open Food Facts → náhled s povinnou atribucí; zboží vznikne až potvrzením,
 * - ignorovaný řádek → vrácení mezi nespárované.
 *
 * Komponenta jen kreslí a hlásí volby; akce nad serverem dělá detail účtenky. Zrcadlo
 * mobilního `ReceiptLineSheet`.
 */
@Component({
  selector: 'app-receipt-line-panel',
  imports: [
    NgTemplateOutlet,
    TranslocoDirective,
    NzButtonModule,
    NzIconModule,
    ProductThumb,
    ReceiptItemTag,
    ReceiptLineMatch,
  ],
  templateUrl: './receipt-line-panel.html',
  styleUrl: './receipt-line-panel.css',
})
export class ReceiptLinePanel {
  protected readonly format = inject(FormatService);
  private readonly transloco = inject(TranslocoService);

  readonly line = input.required<ReceiptLine>();
  readonly currency = input<string | null | undefined>(null);
  /** Kurz ke dni nákupu (`Receipt.conversion`) pro částku v závorce. */
  readonly conversion = input<ReceiptDetail['conversion'] | null | undefined>(null);
  readonly quantityText = input('');
  /** Hledání místo navrženého zboží — u nespárovaného hned, u návrhu po „Jiné zboží". */
  readonly searching = input(false);
  readonly guideActive = input(false);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly canCreate = input(true);

  readonly accepted = output<void>();
  readonly otherRequested = output<void>();
  readonly ignored = output<void>();
  readonly restored = output<void>();
  readonly picked = output<ProductSummary>();
  /** Založit nové zboží — s EANem z hledání (`app-receipt-line-match`), jinak `null`. */
  readonly createNew = output<string | null>();
  readonly skipped = output<void>();
  readonly closed = output<void>();

  protected readonly isGuess = isLineGuess;
  protected readonly isReceiptItem = isReceiptItem;
  protected readonly isOffSuggestion = isLineOffSuggestion;
  protected readonly lineGtin = lineGtin;
  protected readonly lineRawLabel = lineRawLabel;
  /** Ikonka podle upozornění k TOMUHLE nákupu (`ReceiptLine.notices`), ne `product.noticeBadge`. */
  protected readonly lineBadge = computed(() => badgeFromNotices(this.line().notices));

  protected offLabel(candidate: OffCandidateLabelSource): string {
    return offCandidateLabel(candidate, this.format, this.transloco);
  }
}
