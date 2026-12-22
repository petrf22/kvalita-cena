import { CountryService } from '../services/country-service';
import { Component, computed, input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { ProductNotice } from '../models/catalog';
import { highNotices, noticeScopeText, noticeScopesForProduct } from './notice-display';

/**
 * Stažení z prodeje s pokynem „nejíst, vrátit" (HIGH, docs/upozorneni.md) hned u výsledku
 * skenu nebo zadání EANu — v obchodě i doma se má člověk dozvědět, že zboží v ruce je stažené,
 * dřív než otevře detail. Ukazuje jen HIGH; ostatní upozornění řekne ikonka u miniatury a karta
 * na detailu zboží. Bez HIGH upozornění nevykreslí nic.
 *
 * `role="alert"` — objeví se až po akci uživatele (hledání, sken), čtečka ho tak přečte hned.
 */
@Component({
  selector: 'app-notice-recall-alert',
  imports: [NzAlertModule, NzIconModule, RouterLink, TranslocoPipe],
  template: `
    @if (high().length > 0) {
      <div role="alert">
        <nz-alert
          nzType="error"
          nzShowIcon
          [nzIcon]="iconTemplate"
          [nzMessage]="'notice.recallAlert.title' | transloco: { name: productName() }"
          [nzDescription]="descriptionTemplate"
        />
      </div>
      <ng-template #iconTemplate>
        <span nz-icon nzType="warning" nzTheme="fill" aria-hidden="true"></span>
      </ng-template>
      <ng-template #descriptionTemplate>
        <p class="recall-advice">{{ 'notice.highAdvice' | transloco }}</p>
        <ul class="recall-list">
          @for (entry of high(); track entry.notice.id) {
            <li>
              <span class="recall-title" [attr.lang]="entry.notice.lang">{{
                entry.notice.title
              }}</span>
              @for (scope of entry.scopes; track $index) {
                <span class="recall-scope">{{ scope.key | transloco: scope.params }}</span>
              }
            </li>
          }
        </ul>
        @if (showDetailLink()) {
          <a [routerLink]="['/product', productId()]" class="recall-link">
            {{ 'notice.recallAlert.detail' | transloco }}
          </a>
        }
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:has(nz-alert) {
      margin-bottom: var(--kc-space-4);
    }
    .recall-advice {
      margin: 0 0 var(--kc-space-2);
      font-weight: 600;
    }
    .recall-list {
      margin: 0 0 var(--kc-space-2);
      padding-inline-start: var(--kc-space-4);
    }
    .recall-title {
      display: block;
      overflow-wrap: anywhere;
    }
    .recall-scope {
      display: block;
      font-size: var(--kc-font-sm);
      color: var(--kc-text-secondary);
      overflow-wrap: anywhere;
    }
    /* Odkaz je hlavní akce upozornění — na dotyk aspoň 44 px (docs/design.md). */
    .recall-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-weight: 600;
    }
  `,
})
export class NoticeRecallAlert {
  private readonly countryService = inject(CountryService);
  readonly productId = input.required<string>();
  readonly productName = input.required<string>();
  readonly notices = input<readonly ProductNotice[] | null | undefined>([]);
  /** Na zápisu ceny je zboží vybrané, odkaz na detail tam ale pořád dává smysl (celý text). */
  readonly showDetailLink = input(true);

  protected readonly high = computed(() =>
    highNotices(this.notices()).map((notice) => ({
      notice,
      scopes: noticeScopesForProduct(notice, this.productId(), this.countryService.country()).map(
        noticeScopeText,
      ),
    })),
  );
}
