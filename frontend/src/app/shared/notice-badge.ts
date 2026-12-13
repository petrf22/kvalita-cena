import { Component, booleanAttribute, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { NoticeBadge as NoticeBadgeValue } from '../models/catalog';
import { noticeTone, noticeToneIcon, noticeToneLabelKey } from './notice-display';

/**
 * Ikonka upozornění ke zboží (docs/upozorneni.md, fáze 3) — výstražný trojúhelník u negativního
 * upozornění (HIGH = stažení z prodeje červeně a s červeným lemem, ostatní oranžově), pohár
 * u ocenění a úspěchu v testu (zeleně). Bez upozornění nevykreslí nic.
 *
 * Barvu ikony nese sémantická třída typografie ng-zorro (`ant-typography-danger/-warning/
 * -success`) — stejné odstíny jako `nz-alert` stejného typu, docs/design.md vlastní tokeny pro
 * výstrahu a úspěch nemá a barvu nechává na ng-zorro. Textová alternativa (aria-label
 * i tooltip) je povinná: tvar a barva ikonky samy o sobě nic neřeknou čtečce ani barvoslepému.
 *
 * Malá sdílená komponenta bez vlastní stránky — kořenové klíče `notice.badge.*`, stejný vzor
 * jako `quality-badge.ts`. Přes miniaturu ji klade `product-thumb.ts`.
 */
@Component({
  selector: 'app-notice-badge',
  imports: [NzIconModule, TranslocoPipe],
  template: `
    @if (tone(); as tone) {
      <span
        class="notice-badge"
        [class.notice-badge-danger]="tone === 'danger'"
        [attr.role]="decorative() ? null : 'img'"
        [attr.aria-label]="decorative() ? null : (labelKey() | transloco)"
        [attr.title]="decorative() ? null : (labelKey() | transloco)"
        [attr.aria-hidden]="decorative() ? 'true' : null"
      >
        <span
          nz-icon
          [nzType]="icon()"
          nzTheme="fill"
          class="ant-typography"
          [class.ant-typography-danger]="tone === 'danger'"
          [class.ant-typography-warning]="tone === 'warning'"
          [class.ant-typography-success]="tone === 'positive'"
          aria-hidden="true"
        ></span>
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      line-height: 0;
    }
    /* Kruhový podklad, ať je ikonka čitelná i přes fotku zboží. */
    .notice-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--kc-bg-subtle);
      box-shadow: 0 0 0 1px var(--kc-border-split);
      font-size: var(--kc-font-xs);
    }
    /* HIGH (nejíst, vrátit) — lem v barvě chyby, ať se mezi oranžovými neztratí. */
    .notice-badge-danger {
      box-shadow: 0 0 0 1px var(--kc-danger);
    }
  `,
})
export class NoticeBadge {
  readonly badge = input<NoticeBadgeValue | null | undefined>(null);
  /** Vedle ikonky už stojí stejný text (tlačítko u řádku účtenky) — čtečka ho nemá číst dvakrát. */
  readonly decorative = input(false, { transform: booleanAttribute });

  protected readonly tone = computed(() => {
    const badge = this.badge();
    return badge ? noticeTone(badge) : null;
  });
  protected readonly icon = computed(() => noticeToneIcon(this.tone() ?? 'warning'));
  protected readonly labelKey = computed(() => noticeToneLabelKey(this.tone() ?? 'warning'));
}
