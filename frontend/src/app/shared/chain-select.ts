import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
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
    <div class="chain-row">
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
          [nzStatus]="invalid() ? 'error' : ''"
          [nzDisabled]="disabled()"
          [nzNotFoundContent]="notFound"
          [ngModel]="chain()?.id ?? null"
          (ngModelChange)="onSelect($event)"
          (nzOnSearch)="onSearch($event)"
          (nzOpenChange)="onOpenChange($event)"
        >
          @for (option of options(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.name" />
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
export class ChainSelect implements OnInit {
  private readonly storeService = inject(StoreService);
  private readonly countryService = inject(CountryService);
  private readonly language = inject(LanguageService);

  readonly chain = input<ChainChoice | null>(null);
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly allowClear = input(false);
  /** Odkaz na správu řetězců — jen kde je uživatel správce. */
  readonly manageLink = input(false);
  readonly chainChange = output<ChainChoice | null>();

  protected readonly country = signal('');
  protected readonly searching = signal(false);
  protected readonly failed = signal(false);
  private readonly results = signal<ChainChoice[]>([]);
  protected query = '';
  private timer?: ReturnType<typeof setTimeout>;
  private subscription: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.subscription?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.country.set(this.chain()?.country ?? this.countryService.country());
    this.search('');
  }

  /** Vybraný řetězec zůstává v nabídce, i když ho hledání nevrátí (jinak by select zobrazil id). */
  protected options(): ChainChoice[] {
    const selected = this.chain();
    const results = this.results();
    return selected && !results.some((chain) => chain.id === selected.id)
      ? [selected, ...results]
      : results;
  }

  protected countryOptions(): string[] {
    const codes = this.countryService.countries().map((country) => country.code);
    return codes.includes(this.country()) ? codes : [this.country(), ...codes];
  }

  protected countryName(code: string): string {
    return regionName(code, INTL_TAGS[this.language.lang()]) ?? code;
  }

  protected onCountryChange(code: string): void {
    if (code === this.country()) return;
    this.country.set(code);
    this.results.set([]);
    if (this.chain()) this.chainChange.emit(null);
    this.search('');
  }

  protected onSelect(id: string | null): void {
    const chain = this.options().find((option) => option.id === id);
    this.chainChange.emit(chain ? { ...chain, country: this.country() } : null);
  }

  protected onSearch(query: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.search(query), CHAIN_SEARCH_DEBOUNCE_MS);
  }

  /** Po zavření nabídky zůstane poslední filtr — při dalším otevření se nabídne zase celá. */
  protected onOpenChange(open: boolean): void {
    if (open && this.query) this.search('');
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
