import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import {
  ChainCategory,
  ChainFormat,
  ChainStatus,
  ErrorCode,
  StoreCountQualifier,
} from '../../models/generated/enums';
import { AdminChain, AdminChainService } from '../../services/admin-chain-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { CountryService } from '../../services/country-service';
import { FormatService } from '../../services/format-service';
import { GraphQlAppError } from '../../services/graphql-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { onAccountChange } from '../../shared/account-change';
import {
  CHAIN_CATEGORY_KEYS,
  CHAIN_FORMAT_KEYS,
  CHAIN_STATUS_KEYS,
  STORE_COUNT_QUALIFIER_KEYS,
} from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { regionName } from '../../shared/notice-display';
import {
  CHAIN_ALIASES_MAX,
  CHAIN_NAME_MAX,
  CHAIN_NOTE_MAX,
  CHAIN_URL_MAX,
  ChainForm,
  ChainProblem,
  buildChainInput,
  chainFormFrom,
  chainFormProblems,
  emptyChainForm,
} from './chain-form-rules';

type PageState = 'loading' | 'ready' | 'offline' | 'error';

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Správa řetězců (`/admin/chains`, docs/retezce.md) — jen admin (`adminGuard`, server vynucuje
 * `CHAIN_REQUIRES_ADMIN`). Data plní import; pole upravená tady další import nepřepíše. Mazání
 * chybí záměrně: na řetězec se váží obchody, ceny i letáky, stačí ho skrýt.
 */
@Component({
  selector: 'app-admin-chains-page',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  providers: [provideTranslocoScope('admin-chains')],
  templateUrl: './admin-chains-page.html',
  styleUrls: ['../../shared/screen-states.css', './admin-chains-page.css'],
})
export class AdminChainsPage {
  private readonly service = inject(AdminChainService);
  private readonly countryService = inject(CountryService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly pageSize = 20;
  protected readonly categories = Object.values(ChainCategory);
  protected readonly formats = Object.values(ChainFormat);
  protected readonly statuses = Object.values(ChainStatus);
  protected readonly qualifiers = Object.values(StoreCountQualifier);
  protected readonly categoryKeys = CHAIN_CATEGORY_KEYS;
  protected readonly formatKeys = CHAIN_FORMAT_KEYS;
  protected readonly statusKeys = CHAIN_STATUS_KEYS;
  protected readonly qualifierKeys = STORE_COUNT_QUALIFIER_KEYS;
  protected readonly nameMax = CHAIN_NAME_MAX;
  protected readonly noteMax = CHAIN_NOTE_MAX;
  protected readonly urlMax = CHAIN_URL_MAX;
  protected readonly aliasesMax = CHAIN_ALIASES_MAX;

  protected readonly state = signal<PageState>('loading');
  protected readonly refreshing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly chains = signal<AdminChain[]>([]);
  protected readonly total = signal(0);
  protected readonly pageIndex = signal(1);
  protected readonly query = signal('');
  protected readonly country = signal<string | null>(this.countryService.country());
  protected readonly status = signal<ChainStatus | null>(null);
  protected readonly hidden = signal<boolean | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly rowBusy = signal<string | null>(null);
  protected readonly rowError = signal<{ id: string; message: string } | null>(null);

  protected readonly countryOptions = computed(() => {
    const codes = this.countryService.countries().map((country) => country.code);
    const own = this.countryService.country();
    return codes.includes(own) ? codes : [own, ...codes];
  });

  /** Otevřený formulář: `undefined` = zavřený, `null` = nový řetězec. */
  protected readonly editing = signal<AdminChain | null | undefined>(undefined);
  protected readonly form = signal<ChainForm>(emptyChainForm(''));
  protected readonly showProblems = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly problems = computed(() => chainFormProblems(this.form()));

  private loadSubscription: Subscription | null = null;
  private queryTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.load();
    this.connectivity.reconnected$
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.load(this.state() === 'ready'));
    // Guard ověřil správce jen při navigaci — po odhlášení nebo převzetí jiného účtu data zahodit.
    onAccountChange((account) => {
      this.chains.set([]);
      this.editing.set(undefined);
      if (account === null) {
        void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return;
      }
      this.load();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.queryTimer);
      this.loadSubscription?.unsubscribe();
    });
  }

  /** `silent` = obnova zobrazeného seznamu: bez spinneru přes celou stránku. */
  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    this.refreshing.set(true);
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.service
      .list({
        query: this.query().trim() || null,
        country: this.country(),
        status: this.status(),
        hidden: this.hidden(),
        first: this.pageSize,
        offset: (this.pageIndex() - 1) * this.pageSize,
      })
      .subscribe({
        next: (page) => {
          this.refreshing.set(false);
          // Skrytí poslední položky na stránce může stránku vyprázdnit.
          if (page.items.length === 0 && page.total > 0) {
            this.pageIndex.set(Math.ceil(page.total / this.pageSize));
            this.load(true);
            return;
          }
          this.chains.set(page.items);
          this.total.set(page.total);
          this.state.set('ready');
        },
        error: (err: unknown) => {
          this.refreshing.set(false);
          // Filtr už se změnil, starý seznam by mu neodpovídal.
          this.state.set(isNetworkError(err) ? 'offline' : 'error');
          this.errorMessage.set(translateError(err, this.transloco));
        },
      });
  }

  protected onQuery(query: string): void {
    this.query.set(query);
    clearTimeout(this.queryTimer);
    this.queryTimer = setTimeout(() => this.applyFilter(), SEARCH_DEBOUNCE_MS);
  }

  protected applyFilter(): void {
    clearTimeout(this.queryTimer);
    this.pageIndex.set(1);
    this.load(this.state() === 'ready');
  }

  protected onPage(index: number): void {
    this.pageIndex.set(index);
    this.load(true);
  }

  protected countryName(code: string): string {
    return regionName(code, INTL_TAGS[this.language.lang()]) ?? code;
  }

  // --- formulář

  protected openNew(): void {
    this.openForm(null, {
      ...emptyChainForm(this.country() ?? this.countryService.country()),
      name: this.query().trim(),
    });
  }

  protected openEdit(chain: AdminChain): void {
    this.openForm(chain, chainFormFrom(chain));
  }

  private openForm(chain: AdminChain | null, form: ChainForm): void {
    this.message.set(null);
    this.saveError.set(null);
    this.showProblems.set(false);
    this.form.set(form);
    this.editing.set(chain);
  }

  protected closeForm(): void {
    if (!this.saving()) this.editing.set(undefined);
  }

  protected patch(changes: Partial<ChainForm>): void {
    this.form.update((form) => ({ ...form, ...changes }));
  }

  protected hasProblem(problem: ChainProblem): boolean {
    return this.showProblems() && this.problems().includes(problem);
  }

  protected save(): void {
    this.showProblems.set(true);
    if (this.problems().length > 0 || this.saving()) return;
    const editing = this.editing();
    const form = this.form();
    const input = buildChainInput(form);
    this.saving.set(true);
    this.saveError.set(null);
    (editing
      ? this.service.update(editing.id, editing.version, input)
      : this.service.create(form.country, input)
    ).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.message.set(
          this.transloco.translate(editing ? 'admin-chains.saved' : 'admin-chains.created', {
            name: saved.name,
          }),
        );
        this.load(true);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.saveError.set(this.actionError(err));
      },
    });
  }

  protected toggleHidden(chain: AdminChain): void {
    if (this.rowBusy()) return;
    this.rowBusy.set(chain.id);
    this.rowError.set(null);
    this.service.setHidden(chain.id, !chain.hidden).subscribe({
      next: () => {
        this.rowBusy.set(null);
        this.load(true);
      },
      error: (err: unknown) => {
        this.rowBusy.set(null);
        this.rowError.set({ id: chain.id, message: this.actionError(err) });
      },
    });
  }

  private actionError(err: unknown): string {
    if (isNetworkError(err)) return this.transloco.translate('admin-chains.actionOffline');
    if (
      err instanceof GraphQlAppError &&
      (err.code === ErrorCode.ChainNotFound || err.code === ErrorCode.ChainChanged)
    ) {
      this.load(true);
    }
    return translateError(err, this.transloco);
  }
}
