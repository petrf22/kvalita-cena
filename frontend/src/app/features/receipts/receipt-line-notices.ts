import { CountryService } from '../../services/country-service';
import { Component, computed, input, signal, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { ReceiptLine } from '../../models/catalog';
import { NOTICE_KIND_KEYS } from '../../shared/enum-labels';
import { NoticeBadge } from '../../shared/notice-badge';
import {
  badgeFromNotices,
  isHighNotice,
  noticeScopeText,
  noticeScopesForProduct,
  noticeTone,
  noticeToneLabelKey,
} from '../../shared/notice-display';

/**
 * Upozornění ke zboží u řádku účtenky (docs/upozorneni.md, fáze 3) — jen ta, která se týkají
 * TOHOTO nákupu (`ReceiptLine.notices`, filtr podle data nákupu a řetězce dělá server).
 * Ikonka a počet, po rozbalení titulky se šarží a odkaz na detail zboží. Stažení z prodeje
 * (HIGH) je rozbalené hned — šarži na obalu má člověk zkontrolovat, ne ji hledat.
 *
 * Klik na tlačítko neotevře panel řádku: `onLineClick` v detailu účtenky přeskakuje
 * `button` i `a`.
 */
@Component({
  selector: 'app-receipt-line-notices',
  imports: [NoticeBadge, NzIconModule, RouterLink, TranslocoDirective, TranslocoPipe],
  template: `
    @if (entries().length > 0) {
      <ng-container *transloco="let t">
        <button
          type="button"
          class="toggle"
          [class.toggle-danger]="high()"
          [attr.aria-expanded]="expanded()"
          [attr.aria-controls]="listId()"
          (click)="toggled.set(!expanded())"
        >
          <app-notice-badge [badge]="badge()" decorative />
          <!-- Víc upozornění: tón nejzávažnějšího a počet, ať „(2)" nečte jako dvě stažení. -->
          <span
            >{{ labelKey() | transloco }}
            @if (entries().length > 1) {
              · {{ t('receipts.notices.count', { count: entries().length }) }}
            }
          </span>
          <span nz-icon nzType="down" [nzRotate]="expanded() ? 180 : 0" aria-hidden="true"></span>
        </button>
        @if (expanded()) {
          <div class="details" [id]="listId()">
            <ul class="list">
              @for (entry of entries(); track entry.notice.id) {
                <li class="item">
                  <span class="kind">{{ entry.kindKey | transloco }}</span>
                  <span class="title" [attr.lang]="entry.notice.lang">{{
                    entry.notice.title
                  }}</span>
                  @for (scope of entry.scopes; track $index) {
                    <span class="scope">{{ scope.key | transloco: scope.params }}</span>
                  }
                </li>
              }
            </ul>
            @if (line().product; as product) {
              <a [routerLink]="['/product', product.id]" class="detail-link">{{
                t('receipts.notices.detail')
              }}</a>
            }
          </div>
        }
      </ng-container>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:has(.toggle) {
      margin-top: var(--kc-space-2);
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: var(--kc-space-2);
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: var(--kc-font-sm);
      color: var(--kc-text-secondary);
      cursor: pointer;
    }
    .toggle-danger {
      font-weight: 600;
      color: var(--kc-text);
    }
    .details {
      margin-top: var(--kc-space-2);
      padding-left: var(--kc-space-3);
      border-left: 1px solid var(--kc-border);
    }
    .list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: grid;
      gap: var(--kc-space-1);
      margin-bottom: var(--kc-space-2);
      overflow-wrap: anywhere;
    }
    .kind {
      font-size: var(--kc-font-xs);
      color: var(--kc-text-muted);
    }
    .title {
      font-weight: 600;
    }
    .scope {
      font-size: var(--kc-font-sm);
      color: var(--kc-text-secondary);
    }
    @media (max-width: 600px) {
      /* Minimální dotykový cíl 44 px (docs/design.md) — výška, ne písmo. */
      .toggle,
      .detail-link {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
    }
  `,
})
export class ReceiptLineNotices {
  private readonly countryService = inject(CountryService);
  readonly line = input.required<ReceiptLine>();

  /** `null` = uživatel ještě neklikl, platí výchozí stav (rozbaleno jen u HIGH). */
  protected readonly toggled = signal<boolean | null>(null);

  protected readonly entries = computed(() => {
    const line = this.line();
    const productId = line.product?.id ?? null;
    return line.notices.map((notice) => ({
      notice,
      kindKey: NOTICE_KIND_KEYS[notice.kind],
      scopes: productId
        ? noticeScopesForProduct(notice, productId, this.countryService.country()).map(
            noticeScopeText,
          )
        : [],
    }));
  });
  protected readonly badge = computed(() => badgeFromNotices(this.line().notices));
  protected readonly high = computed(() => this.line().notices.some(isHighNotice));
  protected readonly labelKey = computed(() => {
    const badge = this.badge();
    return noticeToneLabelKey(badge ? noticeTone(badge) : 'warning');
  });
  protected readonly expanded = computed(() => this.toggled() ?? this.high());
  protected readonly listId = computed(() => `receipt-line-notices-${this.line().id}`);
}
