import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { Subscription } from 'rxjs';
import { CountryService } from '../services/country-service';
import { INTL_TAGS, LanguageService } from '../services/language-service';
import { StoreService } from '../services/store-service';
import { regionName } from './notice-display';

export interface ChainChoice {
  id: string;
  name: string;
  country?: string;
}

export const CHAIN_LIMIT = 50;
export const CHAIN_SEARCH_DEBOUNCE_MS = 300;

/**
 * Výběr řetězce se zemí (docs/retezce.md). Stejný název mívá v každé zemi jiný řetězec, proto je
 * země vidět a dá se změnit; předvyplní se ze zvoleného řetězce, jinak ze země uživatele.
 * Prázdný výsledek a chyba načtení se liší — bez toho vypadá výpadek jako chybějící řetězec.
 */
@Component({
  selector: 'app-chain-select',
  imports: [FormsModule, RouterLink, TranslocoPipe, NzButtonModule, NzSelectModule],
  template: `
    <div class="chain-row" [class.compact]="compact()">
      <label class="chain-country">
        <span class="chain-label">{{ 'chainSelect.country' | transloco }}</span>
        <nz-select
          class="chain-full"
          nzShowSearch
          [nzDisabled]="disabled()"
          [ngModel]="country()"
          (ngModelChange)="onCountryChange($event)"
        >
          @for (code of countryOptions(); track code) {
            <nz-option [nzValue]="code" [nzLabel]="countryName(code)" />
          }
        </nz-select>
      </label>
      <label class="chain-name">
        <span class="chain-label">{{ label() }}</span>
        <nz-select
          class="chain-full"
          nzShowSearch
          nzServerSearch
          [nzAllowClear]="allowClear()"
          [nzPlaceHolder]="placeholder()"
          [nzLoading]="searching()"
          [nzStatus]="status()"
          [nzDisabled]="disabled()"
          [nzNotFoundContent]="notFound"
          [ngModel]="chain()?.id ?? null"
          (ngModelChange)="onSelect($event)"
          (nzOnSearch)="onSearch($event)"
          (nzOpenChange)="onOpenChange($event)"
        >
          @for (option of options(); track option.id) {
            <nz-option
              [nzValue]="option.id"
              [nzLabel]="option.name"
              [nzHide]="isOutsideSearch(option)"
            />
          }
        </nz-select>
      </label>
    </div>
    <ng-template #notFound>
      <div class="chain-empty">
        @if (searching()) {
          {{ 'chainSelect.loading' | transloco }}
        } @else if (failed()) {
          {{ 'chainSelect.loadFailed' | transloco }}
        } @else {
          {{ 'chainSelect.notFound' | transloco: { country: countryName(country()) } }}
        }
      </div>
    </ng-template>
    @if (failed()) {
      <p class="chain-note chain-error">
        {{ 'chainSelect.loadFailed' | transloco }}
        <button nz-button nzType="link" nzSize="small" type="button" (click)="search(query)">
          {{ 'chainSelect.retry' | transloco }}
        </button>
      </p>
    }
    @if (manageLink()) {
      <p class="chain-note">
        {{ 'chainSelect.missing' | transloco }}
        <a routerLink="/admin/chains">{{ 'chainSelect.manage' | transloco }}</a>
      </p>
    }
  `,
  styles: `
    .chain-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      gap: var(--kc-space-3);
    }

    .chain-country,
    .chain-name {
      display: grid;
      gap: var(--kc-space-1);
      min-width: 0;
    }

    .chain-label {
      font-weight: 600;
    }

    /* Vedle polí s drobným popiskem (detail letáku, vazby upozornění). */
    .compact .chain-label {
      font-size: var(--kc-font-xs);
      font-weight: 400;
      color: var(--kc-text-secondary);
    }

    .chain-full {
      width: 100%;
    }

    .chain-empty {
      padding: var(--kc-space-3);
      color: var(--kc-text-secondary);
    }

    .chain-note {
      margin: var(--kc-space-1) 0 0;
      font-size: var(--kc-font-xs);
      color: var(--kc-text-muted);
    }

    .chain-error {
      color: var(--kc-danger);
    }

    @media (max-width: 600px) {
      .chain-row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ChainSelect {
  private readonly storeService = inject(StoreService);
  private readonly countryService = inject(CountryService);
  private readonly language = inject(LanguageService);

  readonly chain = input<ChainChoice | null>(null);
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly disabled = input(false);
  readonly status = input<'' | 'error' | 'warning'>('');
  /** Výchozí země bez vybraného řetězce (např. země letáku); jinak země uživatele. */
  readonly defaultCountry = input<string | null>(null);
  readonly allowClear = input(false);
  readonly compact = input(false);
  /** Odkaz na správu řetězců — jen kde je uživatel správce. */
  readonly manageLink = input(false);
  readonly chainChange = output<ChainChoice | null>();
  /** Zvolená země — i když řetězec vybraný není. */
  readonly countryChange = output<string>();

  protected readonly country = signal('');
  protected readonly searching = signal(false);
  protected readonly failed = signal(false);
  private readonly results = signal<ChainChoice[]>([]);
  protected query = '';
  private timer?: ReturnType<typeof setTimeout>;
  private subscription: Subscription | null = null;
  private loaded = false;

  constructor() {
    // Vybraný řetězec se může vyměnit i zvenku (uložení, obnova letáku) — země jde s ním. Zrušení
    // výběru zemi nechává být, jinak by se po změně země vrátila zpátky.
    effect(() => {
      const country =
        this.chain()?.country ??
        untracked(() => this.country() || this.defaultCountry() || this.countryService.country());
      untracked(() => this.useCountry(country));
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.subscription?.unsubscribe();
    });
  }

  private useCountry(code: string): void {
    if (code === this.country()) return;
    this.subscription?.unsubscribe();
    clearTimeout(this.timer);
    this.country.set(code);
    this.results.set([]);
    this.searching.set(false);
    this.failed.set(false);
    this.loaded = false;
    this.countryChange.emit(code);
  }

  /** Vybraný řetězec zůstává v nabídce, i když ho hledání nevrátí (jinak by select zobrazil id). */
  protected options(): ChainChoice[] {
    const selected = this.chain();
    const results = this.results();
    return selected && !results.some((chain) => chain.id === selected.id)
      ? [selected, ...results]
      : results;
  }

  /** Vybraný řetězec, který hledání nenašlo: popisek potřebuje, nabídka ne (jinak by zakryl „nenalezeno"). */
  protected isOutsideSearch(option: ChainChoice): boolean {
    return this.query !== '' && !this.results().some((chain) => chain.id === option.id);
  }

  protected countryOptions(): readonly string[] {
    const codes = this.countryService.countryCodes();
    return codes.includes(this.country()) ? codes : [this.country(), ...codes];
  }

  protected countryName(code: string): string {
    return regionName(code, INTL_TAGS[this.language.lang()]) ?? code;
  }

  protected onCountryChange(code: string): void {
    if (code === this.country()) return;
    this.useCountry(code);
    if (this.chain()) this.chainChange.emit(null);
  }

  protected onSelect(id: string | null): void {
    const chain = this.options().find((option) => option.id === id);
    this.chainChange.emit(chain ? { ...chain, country: this.country() } : null);
  }

  protected onSearch(query: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.search(query), CHAIN_SEARCH_DEBOUNCE_MS);
  }

  /** Načítá se až při otevření (vazeb upozornění může být hodně); po zavření zůstane poslední
   *  filtr, další otevření nabídne zase všechno. */
  protected onOpenChange(open: boolean): void {
    if (open && (!this.loaded || this.query)) this.search('');
  }

  protected search(query: string): void {
    clearTimeout(this.timer);
    this.query = query.trim();
    this.subscription?.unsubscribe();
    this.searching.set(true);
    this.failed.set(false);
    this.subscription = this.storeService
      .chains(this.query || null, this.country(), CHAIN_LIMIT)
      .subscribe({
        next: (chains) => {
          this.results.set(chains);
          this.loaded = true;
          this.searching.set(false);
        },
        error: () => {
          this.results.set([]);
          this.failed.set(true);
          this.searching.set(false);
        },
      });
  }
}
