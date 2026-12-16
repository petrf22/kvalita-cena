import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CountryService } from '../../services/country-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { NoticeFeedService } from '../../services/notice-feed-service';
import { ProductService } from '../../services/product-service';
import { KNOWN_COUNTRIES } from '../../shared/known-countries';
import { regionName } from '../../shared/notice-display';
import {
  DEFAULT_NOTICE_PREFS,
  NOTICE_CATEGORY_OTHER,
  NOTICE_COUNTRY_EU,
  NoticePrefs,
  effectiveNoticeCountries,
  isDefaultNoticePrefs,
  noticeCountryOptions,
  rootNoticeCategories,
  withNoticeCategories,
  withNoticeCountries,
} from '../../shared/notice-prefs';

interface CategoryChoice {
  value: string;
  label: string;
}

/**
 * Nastavení přehledu upozornění `/notices` — země zdroje a kategorie (docs/upozorneni.md).
 * Sbalené do řádku se souhrnem, ať na úzkém displeji neodsune upozornění pod dva výběry.
 *
 * Volba žije jen v prohlížeči (`NoticeFeedService`, localStorage). Výchozí země je ta
 * z nastavení appky a celoevropské zdroje; prázdný výběr znamená všechny. Nabídka zemí jsou
 * země, které appka zná (`Query.countries`), a EU; kategorie jsou kořenové a „Ostatní" (nález
 * bez kategorie). Po změně panel vyšle `changed` — přehled se načte znovu od první stránky.
 */
@Component({
  selector: 'app-notice-prefs-panel',
  imports: [FormsModule, TranslocoDirective, NzButtonModule, NzIconModule, NzSelectModule],
  providers: [provideTranslocoScope('notices')],
  templateUrl: './notice-prefs-panel.html',
  styleUrl: './notice-prefs-panel.css',
})
export class NoticePrefsPanel {
  private readonly feed = inject(NoticeFeedService);
  private readonly countryService = inject(CountryService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);

  /** Nastavení se změnilo (už je uložené). */
  readonly changed = output<void>();

  protected readonly prefsOpen = signal(false);
  protected readonly categoryOther = NOTICE_CATEGORY_OTHER;

  private readonly intlTag = computed(() => INTL_TAGS[this.language.lang()]);
  private readonly appCountry = computed(() => this.countryService.country());
  protected readonly selectedCountries = computed(() =>
    effectiveNoticeCountries(this.feed.prefs(), this.appCountry()),
  );
  protected readonly selectedCategories = computed(() => this.feed.prefs().categories ?? []);
  protected readonly prefsDefault = computed(() => isDefaultNoticePrefs(this.feed.prefs()));

  /** Země, které appka zná (`Query.countries`), a EU; než číselník dorazí, statický seznam. */
  protected readonly countryOptions = computed(() => {
    const known = this.countryService.countries().map((country) => country.code);
    return noticeCountryOptions(
      known.length > 0 ? known : KNOWN_COUNTRIES,
      this.selectedCountries(),
      (code) => this.countryLabel(code),
      this.intlTag(),
    );
  });

  private readonly rootCategories = signal<CategoryChoice[]>([]);
  /** Kořenové kategorie; vybrané mimo nabídku (číselník nedorazil) taky, ať jdou odebrat. */
  protected readonly categoryOptions = computed<CategoryChoice[]>(() => {
    const options = [...this.rootCategories()];
    for (const value of this.selectedCategories()) {
      if (value !== NOTICE_CATEGORY_OTHER && !options.some((option) => option.value === value)) {
        options.push({ value, label: value });
      }
    }
    return options;
  });

  constructor() {
    inject(ProductService)
      .categories()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (categories) =>
          this.rootCategories.set(
            rootNoticeCategories(categories, this.intlTag()).map((category) => ({
              value: category.slug,
              label: category.name,
            })),
          ),
        // Bez číselníku zůstane v nabídce „Ostatní" a už vybrané kategorie — filtr dál funguje.
        error: () => {},
      });
  }

  protected setCountries(countries: string[] | null): void {
    this.apply(withNoticeCountries(this.feed.prefs(), countries ?? [], this.appCountry()));
  }

  protected setCategories(categories: string[] | null): void {
    const all = [...this.rootCategories().map((option) => option.value), NOTICE_CATEGORY_OTHER];
    this.apply(withNoticeCategories(this.feed.prefs(), categories ?? [], all));
  }

  protected resetPrefs(): void {
    this.apply(DEFAULT_NOTICE_PREFS);
  }

  private apply(prefs: NoticePrefs): void {
    this.feed.setPrefs(prefs);
    this.changed.emit();
  }

  /** Název země v jazyce appky (`Intl.DisplayNames`); EU má vlastní překlad. */
  protected countryLabel(code: string): string {
    if (code === NOTICE_COUNTRY_EU) return this.transloco.translate('notice.countryEu');
    return regionName(code, this.intlTag()) ?? code;
  }

  private categoryLabel(value: string): string {
    if (value === NOTICE_CATEGORY_OTHER) return this.transloco.translate('notices.prefs.other');
    return this.rootCategories().find((option) => option.value === value)?.label ?? value;
  }

  /** „Česko a Evropská unie" — souhrn sbaleného nastavení; prázdný řetězec = všechny. */
  protected countriesSummary(): string {
    return this.list(this.selectedCountries().map((code) => this.countryLabel(code)));
  }

  protected categoriesSummary(): string {
    return this.list(this.selectedCategories().map((value) => this.categoryLabel(value)));
  }

  /** Výčet podle jazyka — `Intl.ListFormat`, ne vlastní spojky. */
  private list(names: readonly string[]): string {
    try {
      return new Intl.ListFormat(this.intlTag(), { style: 'long', type: 'conjunction' }).format(
        names,
      );
    } catch {
      return names.join(', ');
    }
  }
}
