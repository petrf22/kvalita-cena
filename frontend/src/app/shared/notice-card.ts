import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { ProductNotice } from '../models/catalog';
import { FormatService } from '../services/format-service';
import { INTL_TAGS, LanguageService } from '../services/language-service';
import { NOTICE_KIND_KEYS } from './enum-labels';
import {
  isHighNotice,
  noticeAlertType,
  noticeScopeText,
  noticeScopesForProduct,
  noticeSourceHref,
  noticeSourceLabel,
  noticeTone,
  noticeToneClass,
  noticeToneIcon,
  noticeValidityText,
} from './notice-display';

/**
 * Jedno upozornění ke zboží jako karta (docs/upozorneni.md, fáze 3) — detail zboží. Barva podle
 * tónu je předvolba `nz-alert` (HIGH = `error`, jiné negativní `warning`, pozitivní `success`),
 * žádné vlastní barvy (docs/design.md).
 *
 * Obsah drží zásady z docs/upozorneni.md: vždy odkaz na zdroj (v novém okně, bez `opener`
 * a refereru), šarže/DMT a řetězec z vazby na TOTO zboží (`productId`), platnost jen když končí,
 * a poznámka, že upozornění zveřejnil moderátor podle zdroje — appka sama nic netvrdí.
 */
@Component({
  selector: 'app-notice-card',
  imports: [NzAlertModule, NzIconModule, TranslocoPipe],
  template: `
    <nz-alert
      [class]="toneClass()"
      [nzType]="alertType()"
      nzShowIcon
      [nzIcon]="iconTemplate"
      [nzMessage]="messageTemplate"
      [nzDescription]="descriptionTemplate"
    />
    <ng-template #iconTemplate>
      <span nz-icon [nzType]="icon()" nzTheme="fill" aria-hidden="true"></span>
    </ng-template>
    <ng-template #messageTemplate>
      <span class="notice-kind">{{ kindKey() | transloco }}</span>
      <span class="notice-title" role="heading" aria-level="2" [attr.lang]="notice().lang">{{
        notice().title
      }}</span>
    </ng-template>
    <ng-template #descriptionTemplate>
      @if (high()) {
        <p class="notice-advice">{{ 'notice.highAdvice' | transloco }}</p>
      }
      <!-- textContent, ne interpolace: pre-wrap by ukázal odsazení šablony jako mezery. -->
      <p class="notice-body" [attr.lang]="notice().lang" [textContent]="notice().body"></p>
      @if (foreignLanguage(); as language) {
        <p class="notice-meta">{{ 'notice.textLang' | transloco: { language } }}</p>
      }
      @for (scope of scopes(); track $index) {
        <p class="notice-scope">{{ scope.key | transloco: scope.params }}</p>
      }
      @if (validity(); as validity) {
        <p class="notice-meta">{{ validity.key | transloco: validity.params }}</p>
      }
      @if (sourceHref(); as href) {
        <p class="notice-meta">
          {{ 'notice.sourceLabel' | transloco }}
          <a
            [href]="href"
            target="_blank"
            rel="noopener noreferrer"
            [attr.aria-label]="'notice.sourceLinkLabel' | transloco: { source: sourceLabel() }"
            >{{ sourceLabel() }} <span nz-icon nzType="export" aria-hidden="true"></span
          ></a>
          @if (notice().sourcePublishedAt) {
            ({{ format.date(notice().sourcePublishedAt) }})
          }
        </p>
      }
      <p class="notice-footnote">
        {{ 'notice.publishedBy' | transloco: { date: format.date(notice().publishedAt) } }}
      </p>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .notice-kind {
      display: block;
      font-size: var(--kc-font-xs);
      color: var(--kc-text-secondary);
    }
    .notice-title {
      display: block;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .notice-advice {
      margin: 0 0 var(--kc-space-2);
      font-weight: 600;
    }
    .notice-body {
      margin: 0 0 var(--kc-space-2);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .notice-scope {
      margin: 0 0 var(--kc-space-1);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .notice-meta {
      margin: 0 0 var(--kc-space-1);
      font-size: var(--kc-font-sm);
      color: var(--kc-text-secondary);
      overflow-wrap: anywhere;
    }
    .notice-footnote {
      margin: var(--kc-space-2) 0 0;
      font-size: var(--kc-font-xs);
      color: var(--kc-text-muted);
    }
  `,
})
export class NoticeCard {
  protected readonly format = inject(FormatService);
  private readonly language = inject(LanguageService);

  readonly notice = input.required<ProductNotice>();
  /** Zboží, u kterého se karta ukazuje — vybere šarže a řetězce z vazeb právě na něj. */
  readonly productId = input<string | null>(null);

  private readonly tone = computed(() => noticeTone(this.notice()));
  protected readonly toneClass = computed(() => noticeToneClass(this.tone()));
  protected readonly alertType = computed(() => noticeAlertType(this.tone()));
  protected readonly icon = computed(() => noticeToneIcon(this.tone()));
  protected readonly high = computed(() => isHighNotice(this.notice()));
  protected readonly kindKey = computed(() => NOTICE_KIND_KEYS[this.notice().kind]);
  protected readonly sourceHref = computed(() => noticeSourceHref(this.notice()));
  protected readonly sourceLabel = computed(() => noticeSourceLabel(this.notice()) ?? '');

  protected readonly scopes = computed(() => {
    const productId = this.productId();
    return productId ? noticeScopesForProduct(this.notice(), productId).map(noticeScopeText) : [];
  });

  /** Datum se formátuje podle jazyka appky — computed by na přepnutí jazyka nezareagoval. */
  protected validity() {
    return noticeValidityText(this.notice(), (iso) => this.format.date(iso));
  }

  /**
   * Text upozornění je zatím vždy česky (`lang`) — v jiném jazyce appky se řekne, v jakém je,
   * stejně jako u názvu zboží z jiného jazyka (docs/lokalizace.md). Název jazyka dodá
   * `Intl.DisplayNames`, ne vlastní překlady.
   */
  protected foreignLanguage(): string | null {
    const lang = this.notice().lang;
    const appLang = this.language.lang();
    if (!lang || lang === appLang) return null;
    try {
      return new Intl.DisplayNames([INTL_TAGS[appLang]], { type: 'language' }).of(lang) ?? lang;
    } catch {
      return lang;
    }
  }
}
