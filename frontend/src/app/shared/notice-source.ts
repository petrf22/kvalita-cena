import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { ProductNotice } from '../models/catalog';
import { FormatService } from '../services/format-service';
import { INTL_TAGS, LanguageService } from '../services/language-service';
import { NOTICE_LEAD_KEYS } from './enum-labels';
import {
  NOTICE_LINK_MARKER,
  foreignSourceLang,
  languageName,
  noticeSourceHref,
  noticeSourceLabel,
  regionName,
  textAroundMarker,
} from './notice-display';

/**
 * Úvod upozornění nad jeho shrnutím (docs/upozorneni.md, „Zobrazení") — věta podle druhu
 * s odkazem na zdroj, země zdroje a u cizojazyčného zdroje rada, že si stránku jde přeložit
 * v prohlížeči. Sdílí ji karta u zboží (`notice-card.ts`) a seznam `/notices`, ať obě místa
 * mluví o zdroji stejně.
 *
 * Odkaz vede vždy na originální stránku (v novém okně, bez `opener` a refereru): shrnutí je
 * vlastní text appky, rozhodující je zdroj, a ten appka nepřekládá ani nekopíruje.
 */
@Component({
  selector: 'app-notice-source',
  imports: [NzIconModule, TranslocoPipe],
  template: `
    @let details =
      (sourcePublishedAt() ? 'notice.detailsDated' : 'notice.details')
        | transloco: { source: marker, date: sourcePublishedAt() };
    @let parts = around(details);
    <p class="notice-lead">
      {{ leadKey() | transloco }}
      @if (href(); as href) {
        {{ parts.before
        }}<a
          [href]="href"
          target="_blank"
          rel="noopener noreferrer"
          [attr.aria-label]="'notice.sourceLinkLabel' | transloco: { source: label() }"
          >{{ label() }} <span nz-icon nzType="export" aria-hidden="true"></span></a
        >{{ parts.after }}
      }
    </p>
    <p class="notice-origin">
      @if (countryName(); as country) {
        {{ 'notice.sourceCountry' | transloco: { country } }}
      } @else {
        {{ 'notice.sourceCountry' | transloco: { country: 'notice.countryEu' | transloco } }}
      }
      @if (sourceLanguage(); as language) {
        <span class="notice-translate">{{
          'notice.sourceLangHint' | transloco: { language }
        }}</span>
      }
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--kc-space-1);
    }
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .notice-origin {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--kc-space-2);
      font-size: var(--kc-font-xs);
      color: var(--kc-text-muted);
    }
  `,
})
export class NoticeSource {
  private readonly language = inject(LanguageService);
  private readonly format = inject(FormatService);

  readonly notice = input.required<ProductNotice>();

  protected readonly marker = NOTICE_LINK_MARKER;
  protected readonly leadKey = computed(() => NOTICE_LEAD_KEYS[this.notice().kind]);
  protected readonly href = computed(() => noticeSourceHref(this.notice()));
  protected readonly label = computed(() => noticeSourceLabel(this.notice()) ?? '');

  private readonly intlTag = computed(() => INTL_TAGS[this.language.lang()]);
  /** Datum podle jazyka appky — `format.date` čte signál jazyka, computed se s ním přepočítá. */
  protected readonly sourcePublishedAt = computed(() => {
    const date = this.notice().sourcePublishedAt;
    return date ? this.format.date(date) : null;
  });
  /** `null` u celoevropského zdroje — ten má vlastní překlad `notice.countryEu`. */
  protected readonly countryName = computed(() =>
    regionName(this.notice().country, this.intlTag()),
  );
  protected readonly sourceLanguage = computed(() => {
    const code = foreignSourceLang(this.notice(), this.language.lang());
    return code ? languageName(code, this.intlTag()) : null;
  });

  protected around(text: string) {
    return textAroundMarker(text);
  }
}
