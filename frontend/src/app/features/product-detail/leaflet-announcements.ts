import { Component, computed, inject, input } from '@angular/core';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTagModule } from 'ng-zorro-antd/tag';
import type { PriceAnnouncement } from '../../models/catalog';
import { FormatService } from '../../services/format-service';
import { LanguageService } from '../../services/language-service';
import { PRICE_KIND_KEYS } from '../../shared/enum-labels';
import { isUpcoming, leafletPriceText } from '../../shared/leaflet-price';
import { toIsoDate } from '../../shared/price-rows';

/**
 * „Akce v letácích" na detailu zboží (docs/letaky.md, fáze 3) — oznámení řetězce z akčního
 * letáku s platností od–do. Je to výrok obchodu, ne cena, kterou někdo viděl v regále, proto
 * má vlastní blok se štítkem „z letáku" a NIKDY se nemíchá do tabulky cen ani do grafu
 * (`core.price_announcement` nevstupuje do `agg.*`). Prázdný seznam = blok se nevykreslí.
 *
 * `converted` je přepočet jednotkové ceny do zobrazovací měny (kurz k začátku platnosti,
 * u budoucí akce k dnešku) — ukazuje se stejně jako u ostatních cen: přepočet, originál v title.
 */
@Component({
  selector: 'app-leaflet-announcements',
  imports: [TranslocoDirective, TranslocoPipe, NzCardModule, NzTagModule],
  template: `
    @if (rows().length > 0) {
      <ng-container *transloco="let t; scope: 'product-detail'">
        <nz-card [nzTitle]="t('product-detail.announcements.title')" class="announcements-card">
          <ul class="announcement-list">
            @for (row of rows(); track row.announcement.id) {
              <li class="announcement">
                <div class="announcement-head">
                  <span class="announcement-chain">{{ row.announcement.chain.name }}</span>
                  <nz-tag class="announcement-tag">{{
                    t('product-detail.announcements.fromLeaflet')
                  }}</nz-tag>
                  <nz-tag class="announcement-tag" nzColor="blue">{{
                    priceKindKeys[row.announcement.priceKind] | transloco
                  }}</nz-tag>
                  @if (row.upcoming) {
                    <nz-tag class="announcement-tag" nzColor="gold">{{
                      t('product-detail.announcements.upcoming', {
                        date: format.date(row.announcement.validFrom),
                      })
                    }}</nz-tag>
                  }
                </div>
                <p class="announcement-price">
                  <span class="announcement-amount">{{ row.price }}</span>
                  @if (row.announcement.regularPrice != null) {
                    <s
                      class="announcement-regular"
                      [attr.aria-label]="
                        t('product-detail.announcements.regularPrice', { price: row.regular })
                      "
                      >{{ row.regular }}</s
                    >
                  }
                </p>
                <p class="announcement-meta">
                  @if (row.announcement.unitPrice != null) {
                    @if (row.announcement.converted; as converted) {
                      <span
                        [title]="
                          format.money(row.announcement.unitPrice, row.announcement.currency)
                        "
                        >{{
                          t('product-detail.announcements.unitPrice', {
                            price: format.money(converted.amount, converted.currency),
                          })
                        }}</span
                      >
                    } @else {
                      {{
                        t('product-detail.announcements.unitPrice', {
                          price: format.money(
                            row.announcement.unitPrice,
                            row.announcement.currency
                          ),
                        })
                      }}
                    }
                    ·
                  }
                  {{
                    t('product-detail.announcements.validity', {
                      from: format.date(row.announcement.validFrom),
                      to: format.date(row.announcement.validTo),
                    })
                  }}
                </p>
              </li>
            }
          </ul>
          <p class="announcements-note">{{ t('product-detail.announcements.note') }}</p>
        </nz-card>
      </ng-container>
    }
  `,
  styles: `
    /* Stejná mezera pod kartou jako u ostatních karet detailu (product-detail-page.css). */
    .announcements-card {
      display: block;
      margin-bottom: var(--kc-space-5);
    }
    .announcement-list {
      display: grid;
      gap: var(--kc-space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .announcement {
      display: grid;
      gap: var(--kc-space-1);
      padding-bottom: var(--kc-space-3);
      border-bottom: 1px solid var(--kc-border-split);
    }
    .announcement:last-child {
      padding-bottom: 0;
      border-bottom: 0;
    }
    .announcement-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--kc-space-2);
    }
    .announcement-chain {
      font-weight: 600;
    }
    .announcement-tag {
      margin: 0;
    }
    .announcement-price {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--kc-space-2);
      margin: 0;
    }
    .announcement-amount {
      font-size: var(--kc-font-lg);
      font-weight: 600;
    }
    .announcement-regular {
      color: var(--kc-text-muted);
    }
    .announcement-meta {
      margin: 0;
      font-size: var(--kc-font-sm);
      color: var(--kc-text-secondary);
    }
    .announcements-note {
      margin: var(--kc-space-3) 0 0;
      font-size: var(--kc-font-xs);
      color: var(--kc-text-muted);
    }
  `,
})
export class LeafletAnnouncements {
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  protected readonly format = inject(FormatService);

  readonly announcements = input<readonly PriceAnnouncement[]>([]);

  protected readonly priceKindKeys = PRICE_KIND_KEYS;

  protected readonly rows = computed(() => {
    // Jazyk jako závislost — text ceny skládá překlad a formát podle jazyka appky.
    this.language.lang();
    const today = toIsoDate(new Date());
    return this.announcements().map((announcement) => ({
      announcement,
      upcoming: isUpcoming(announcement.validFrom, today),
      price:
        leafletPriceText(
          announcement,
          announcement.currency,
          (amount, currency) => this.format.money(amount, currency),
          (qty, total) =>
            this.transloco.translate('product-detail.announcements.multibuy', { qty, total }),
        ) ?? '—',
      regular:
        announcement.regularPrice != null
          ? this.format.money(announcement.regularPrice, announcement.currency)
          : null,
    }));
  });
}
