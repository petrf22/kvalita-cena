import { CountryService } from '../services/country-service';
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
  languageName,
  noticeAlertType,
  noticeScopeText,
  noticeScopesForProduct,
  noticeTone,
  noticeToneClass,
  noticeToneIcon,
  noticeValidityText,
  primaryLanguage,
} from './notice-display';
import { NoticeSource } from './notice-source';

/**
 * Jedno upozornění ke zboží jako karta (docs/upozorneni.md, fáze 3) — detail zboží. Barva podle
 * tónu je předvolba `nz-alert` (HIGH = `error`, jiné negativní `warning`, pozitivní `success`),
 * žádné vlastní barvy (docs/design.md).
 *
 * Obsah drží zásady z docs/upozorneni.md: úvodní věta s odkazem na zdroj a zemí zdroje
 * (`NoticeSource`), šarže/DMT a řetězec z vazby na TOTO zboží (`productId`), platnost jen když
 * končí, a poznámka, kdo upozornění zveřejnil — moderátor podle zdroje, nebo (úřední zdroj)
 * appka sama podle úředního zdroje. Appka sama nic netvrdí.
 */
@Component({
  selector: 'app-notice-card',
  imports: [NzAlertModule, NzIconModule, NoticeSource, TranslocoPipe],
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
      <app-notice-source class="notice-source" [notice]="notice()" />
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
      <p class="notice-footnote">
        {{
          (notice().official ? 'notice.publishedOfficial' : 'notice.publishedBy')
            | transloco: { date: format.date(notice().publishedAt) }
        }}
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
    .notice-source {
      margin-bottom: var(--kc-space-2);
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
  private readonly countryService = inject(CountryService);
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

  protected readonly scopes = computed(() => {
    const productId = this.productId();
    return productId
      ? noticeScopesForProduct(this.notice(), productId, this.countryService.country()).map(
          noticeScopeText,
        )
      : [];
  });

  /** Datum se formátuje podle jazyka appky — computed by na přepnutí jazyka nezareagoval. */
  protected validity() {
    return noticeValidityText(this.notice(), (iso) => this.format.date(iso));
  }

  /**
   * Shrnutí přichází v jazyce appky, pokud ho server v tom jazyce má (`lang`); jinak se řekne,
   * v jakém je, stejně jako u názvu zboží z jiného jazyka (docs/lokalizace.md). Název jazyka
   * dodá `Intl.DisplayNames`, ne vlastní překlady.
   */
  protected foreignLanguage(): string | null {
    const lang = primaryLanguage(this.notice().lang);
    const appLang = this.language.lang();
    if (!lang || lang === appLang) return null;
    return languageName(lang, INTL_TAGS[appLang]);
  }
}
