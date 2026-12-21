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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, Subscription } from 'rxjs';
import type { LeafletSource, RetailChain } from '../../models/catalog';
import { ErrorCode, LeafletFetchKind } from '../../models/generated/enums';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { GraphQlAppError } from '../../services/graphql-service';
import { LeafletSourceService } from '../../services/leaflet-source-service';
import { StoreService } from '../../services/store-service';
import { onAccountChange } from '../../shared/account-change';
import { LEAFLET_FETCH_KIND_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { RelativeDatePipe } from '../../shared/relative-date.pipe';
import {
  LEAFLET_FETCH_KINDS,
  LeafletSourceForm,
  SOURCE_INTERVAL_MAX,
  SOURCE_INTERVAL_MIN,
  SOURCE_NAME_MAX,
  SOURCE_PATTERN_MAX,
  SOURCE_TERMS_MAX,
  SOURCE_HOSTS_MAX,
  SOURCE_URL_MAX,
  buildSourceInput,
  emptySourceForm,
  sourceFormFrom,
  sourceFormProblems,
} from './leaflet-source-rules';

type PageState = 'loading' | 'ready' | 'error' | 'offline';
type RowBusy = 'check' | 'delete' | 'toggle';

const CHAIN_LIMIT = 50;
const CHAIN_SEARCH_DEBOUNCE_MS = 300;

/**
 * Zdroje akčních letáků (`/admin/leaflet-sources`, jen admin — `adminGuard`, server vynucuje
 * `LEAFLET_REQUIRES_ADMIN`). Agent zdroj kontroluje po `checkIntervalHours` a výsledek
 * i chybu zapíše zpátky; tady admin zdroj přidá, upraví, vypne nebo nechá zkontrolovat hned.
 * Zdroj se zapíná až po ověření podmínek užití webu řetězce (robots.txt, `termsNote`).
 */
@Component({
  selector: 'app-admin-leaflet-sources-page',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    RelativeDatePipe,
  ],
  providers: [provideTranslocoScope('admin-leaflet-sources')],
  templateUrl: './admin-leaflet-sources-page.html',
  styleUrls: ['../../shared/screen-states.css', './admin-leaflet-sources-page.css'],
})
export class AdminLeafletSourcesPage {
  private readonly sourceService = inject(LeafletSourceService);
  private readonly storeService = inject(StoreService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly fetchKinds = LEAFLET_FETCH_KINDS;
  protected readonly fetchKindKeys = LEAFLET_FETCH_KIND_KEYS;
  protected readonly indexPage = LeafletFetchKind.IndexPage;
  protected readonly nameMax = SOURCE_NAME_MAX;
  protected readonly urlMax = SOURCE_URL_MAX;
  protected readonly patternMax = SOURCE_PATTERN_MAX;
  protected readonly termsMax = SOURCE_TERMS_MAX;
  protected readonly hostsMax = SOURCE_HOSTS_MAX;
  protected readonly intervalMin = SOURCE_INTERVAL_MIN;
  protected readonly intervalMax = SOURCE_INTERVAL_MAX;

  protected readonly state = signal<PageState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly sources = signal<LeafletSource[]>([]);
  protected readonly rowBusy = signal<{ id: string; action: RowBusy } | null>(null);
  protected readonly rowError = signal<{ id: string; message: string } | null>(null);
  protected readonly message = signal<string | null>(null);

  /** Otevřený formulář: `undefined` = zavřený, `null` = nový zdroj. */
  protected readonly editing = signal<LeafletSource | null | undefined>(undefined);
  protected readonly form = signal<LeafletSourceForm>(emptySourceForm());
  /** Problémy se ukážou až po prvním pokusu o uložení — prázdný formulář nemá křičet. */
  protected readonly showProblems = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly problems = computed(() => sourceFormProblems(this.form()));

  private readonly chainResults = signal<RetailChain[]>([]);
  protected readonly chainSearching = signal(false);
  protected readonly chainOptions = computed(() => {
    const byId = new Map<string, { id: string; name: string }>();
    const current = this.form().chain;
    if (current) byId.set(current.id, current);
    for (const chain of this.chainResults()) byId.set(chain.id, chain);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  });
  private chainTimer?: ReturnType<typeof setTimeout>;
  private chainSubscription: Subscription | null = null;
  private loadSubscription: Subscription | null = null;

  constructor() {
    this.load();
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.load(this.state() === 'ready');
    });
    // Guard ověřil správce jen při navigaci — po odhlášení nebo převzetí jiného účtu data zahodit.
    onAccountChange((account) => {
      this.sources.set([]);
      if (account === null) {
        void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return;
      }
      this.load();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.chainTimer);
      this.chainSubscription?.unsubscribe();
      this.loadSubscription?.unsubscribe();
    });
  }

  /** `silent` = obnova zobrazeného seznamu: bez spinneru, výpadek sítě ho nechá být. */
  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.sourceService.list().subscribe({
      next: (sources) => {
        this.sources.set(sources);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        if (this.leaveIfNotAdmin(err) || silent) return;
        if (isNetworkError(err)) {
          this.state.set('offline');
          return;
        }
        this.errorMessage.set(translateError(err, this.transloco));
        this.state.set('error');
      },
    });
  }

  /** Účet už není správce (role odebrána, jiný účet) — pryč z administrace. */
  private leaveIfNotAdmin(err: unknown): boolean {
    if (err instanceof GraphQlAppError && err.code === ErrorCode.LeafletRequiresAdmin) {
      this.sources.set([]);
      void this.router.navigate(['/']);
      return true;
    }
    return false;
  }

  // --- formulář

  protected openNew(): void {
    this.openForm(null, emptySourceForm());
  }

  protected openEdit(source: LeafletSource): void {
    this.openForm(source, sourceFormFrom(source));
  }

  private openForm(source: LeafletSource | null, form: LeafletSourceForm): void {
    this.message.set(null);
    this.form.set(form);
    this.showProblems.set(false);
    this.saveError.set(null);
    this.editing.set(source);
    if (this.chainResults().length === 0) this.searchChains('');
  }

  protected closeForm(): void {
    if (this.saving()) return;
    this.editing.set(undefined);
  }

  protected patch(changes: Partial<LeafletSourceForm>): void {
    this.form.update((form) => ({ ...form, ...changes }));
  }

  protected setChain(chainId: string | null): void {
    const chain = chainId ? (this.chainOptions().find((c) => c.id === chainId) ?? null) : null;
    this.patch({ chain });
  }

  protected hasProblem(problem: string): boolean {
    return this.showProblems() && this.problems().includes(problem as never);
  }

  protected save(): void {
    this.showProblems.set(true);
    if (this.problems().length > 0 || this.saving()) return;
    const editing = this.editing();
    const input = buildSourceInput(this.form());
    const request$: Observable<LeafletSource> = editing
      ? this.sourceService.update(editing.id, input)
      : this.sourceService.create(input);
    this.saving.set(true);
    this.saveError.set(null);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.upsert(saved);
        this.editing.set(undefined);
        this.message.set(
          this.transloco.translate(
            editing ? 'admin-leaflet-sources.saved' : 'admin-leaflet-sources.created',
            { name: saved.name },
          ),
        );
      },
      error: (err: unknown) => {
        this.saving.set(false);
        if (this.leaveIfNotAdmin(err)) return;
        this.saveError.set(
          isNetworkError(err)
            ? this.transloco.translate('admin-leaflet-sources.actionOffline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  protected onChainSearch(query: string): void {
    clearTimeout(this.chainTimer);
    this.chainTimer = setTimeout(() => this.searchChains(query), CHAIN_SEARCH_DEBOUNCE_MS);
  }

  private searchChains(query: string): void {
    this.chainSubscription?.unsubscribe();
    this.chainSearching.set(true);
    this.chainSubscription = this.storeService
      .chains(query.trim() || null, null, CHAIN_LIMIT)
      .subscribe({
        next: (chains) => {
          this.chainResults.set(chains);
          this.chainSearching.set(false);
        },
        error: () => this.chainSearching.set(false),
      });
  }

  // --- akce v řádku

  /** Zapnout/vypnout rovnou ze seznamu — server bere celý zdroj, ostatní pole se nemění. */
  protected toggle(source: LeafletSource, enabled: boolean): void {
    if (this.rowBusy()) return;
    const input = buildSourceInput({ ...sourceFormFrom(source), enabled });
    this.runRow(source, 'toggle', this.sourceService.update(source.id, input), (saved) =>
      this.upsert(saved),
    );
  }

  protected checkNow(source: LeafletSource): void {
    this.runRow(source, 'check', this.sourceService.checkNow(source.id), (saved) => {
      this.upsert(saved);
      this.message.set(
        this.transloco.translate('admin-leaflet-sources.checkQueued', { name: saved.name }),
      );
    });
  }

  protected remove(source: LeafletSource): void {
    this.runRow(source, 'delete', this.sourceService.delete(source.id), () => {
      this.sources.update((list) => list.filter((s) => s.id !== source.id));
      this.message.set(
        this.transloco.translate('admin-leaflet-sources.deleted', { name: source.name }),
      );
    });
  }

  private runRow<T>(
    source: LeafletSource,
    action: RowBusy,
    request$: Observable<T>,
    done: (result: T) => void,
  ): void {
    if (this.rowBusy()) return;
    this.rowBusy.set({ id: source.id, action });
    this.rowError.set(null);
    this.message.set(null);
    request$.subscribe({
      next: (result) => {
        this.rowBusy.set(null);
        done(result);
      },
      error: (err: unknown) => {
        this.rowBusy.set(null);
        if (this.leaveIfNotAdmin(err)) return;
        this.rowError.set({
          id: source.id,
          message: isNetworkError(err)
            ? this.transloco.translate('admin-leaflet-sources.actionOffline')
            : translateError(err, this.transloco),
        });
      },
    });
  }

  private upsert(saved: LeafletSource): void {
    this.sources.update((list) => {
      const index = list.findIndex((s) => s.id === saved.id);
      if (index === -1) return [...list, saved];
      return list.map((s) => (s.id === saved.id ? saved : s));
    });
  }

  protected isBusy(source: LeafletSource, action: RowBusy): boolean {
    const busy = this.rowBusy();
    return busy?.id === source.id && busy.action === action;
  }
}
