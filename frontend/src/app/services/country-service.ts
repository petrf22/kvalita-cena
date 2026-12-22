import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, map, of, switchMap, take } from 'rxjs';
import { KNOWN_COUNTRIES } from '../shared/known-countries';
import { AuthService } from './auth-service';
import { ConnectivityService } from './connectivity-service';
import { GraphQlService } from './graphql-service';
import { LanguageService, readInitialLang } from './language-service';
import { ViewerService } from './viewer-service';
import { graphql } from '../models/generated';

export interface CountryOption {
  code: string;
  currency: string;
  defaultLocale: string | null;
}

const STORAGE_KEY = 'kac.country';
/**
 * Neodeslaná volba účtu: `<země>:<jedinečná značka>`. Nese i hodnotu, protože ji může dokončit jiná
 * záložka, která má v paměti ještě starou zemi; značka pozná, že ji mezitím nahradila novější volba.
 */
const pendingKey = (account: string) => `kac.country.pending.${account}`;

/** Jen výchozí HÁDANKA, než si uživatel zemi sám nastaví nebo se převezme z účtu — nikdy zdroj pravdy. */
const LANG_TO_COUNTRY: Record<string, string> = {
  cs: 'CZ',
  sk: 'SK',
  pl: 'PL',
  en: 'CZ',
  de: 'DE',
};

function readInitialCountry(): string {
  return localStorage.getItem(STORAGE_KEY) ?? LANG_TO_COUNTRY[readInitialLang()] ?? 'CZ';
}

/**
 * Přepínač země nezávislý na jazyku (docs/lokalizace.md, "Country selector v UI" — Čech žijící
 * v Polsku chce české UI a polské ceny). Na rozdíl od jazyka patří země k ÚČTU: přihlášenému
 * platí poslední volba z kteréhokoli zařízení. Převezme se při startu, přihlášení, návratu
 * na záložku a obnovení sítě ({@link sync}); volba zapsaná bez sítě se nejdřív odešle a do té
 * doby ji hodnota ze serveru nepřepíše. Anonym má jen místní volbu (localStorage).
 * Dotazy posílají zemi dál výslovně, server ji z účtu bere jen jako náhradu za chybějící.
 *
 * Ovlivňuje: výchozí zemi/měnu formuláře zakládání obchodu (store-form), filtr `country`
 * v hledání (search-page) a popisek "Cena (Kč/€/zł)" u obchodů, u kterých appka ještě nezná
 * `store.country` (nový obchod v modalu). NEMĚNÍ měnu už zapsaných cen ani existujících
 * obchodů — ta je vlastností konkrétní provozovny, ne vieweru (CurrencyResolver.forStore).
 */
@Injectable({ providedIn: 'root' })
export class CountryService {
  private readonly graphQl = inject(GraphQlService);
  private readonly auth = inject(AuthService);
  private readonly languageService = inject(LanguageService);
  private readonly viewerService = inject(ViewerService);

  private syncSubscription: Subscription | null = null;
  /** Zápis země na cestě — další čeká na jeho konec, viz {@link push}. */
  private pushing = false;
  private syncAfterPush = false;

  readonly country = signal<string>(readInitialCountry());
  /** Číselník ze serveru (app.i18n.country-currency/country-locale) — prázdné, dokud dotaz nedoběhne. */
  readonly countries = signal<CountryOption[]>([]);
  /** Kódy zemí pro výběr — bez číselníku statický seznam, vždy včetně zvolené země. */
  readonly countryCodes = computed(() => {
    const loaded = this.countries().map((country) => country.code);
    const codes = loaded.length > 0 ? loaded : KNOWN_COUNTRIES;
    return codes.includes(this.country()) ? codes : [this.country(), ...codes];
  });

  constructor() {
    effect(() => localStorage.setItem(STORAGE_KEY, this.country()));
    this.loadCountries();
    // Start i přihlášení (jiného) účtu; obnova tokenu `accountUid` nemění.
    effect(() => {
      this.auth.accountUid();
      untracked(() => this.sync());
    });
    inject(ConnectivityService)
      .reconnected$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.sync();
        if (this.countries().length === 0) this.loadCountries();
      });
    const onVisible = () => {
      if (document.visibilityState === 'visible') this.sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
  }

  setCountry(country: string): void {
    if (country === this.country()) return;
    this.country.set(country);
    this.queue(country);
  }

  /** Srovná zemi s účtem — viz popis třídy. Výpadek se tiše přejde, zkusí se to příště. */
  private sync(): void {
    this.syncSubscription?.unsubscribe();
    const account = this.auth.accountUid();
    if (account === null) return;
    if (this.pushing) {
      this.syncAfterPush = true;
      return;
    }
    if (this.push(account)) return;
    const lang = this.languageService.lang();
    this.syncSubscription = this.viewerService
      .me()
      .pipe(
        // Účet bez země dostane výchozí ze zařízení. Není to volba uživatele, proto nejde do fronty
        // neodeslaných a server ji uloží, jen když je země pořád prázdná.
        switchMap((viewer) =>
          viewer && !viewer.country
            ? this.viewerService.initializeCountry(lang, this.country())
            : of(viewer),
        ),
      )
      .subscribe({
        next: (viewer) => {
          if (!viewer || this.auth.accountUid() !== account) return;
          // Jiná záložka mohla mezitím zapsat novější volbu.
          if (this.push(account)) return;
          if (viewer.country) this.country.set(viewer.country);
        },
        error: () => undefined,
      });
  }

  private queue(country: string): void {
    const account = this.auth.accountUid();
    if (account === null) return;
    localStorage.setItem(pendingKey(account), `${country}:${Date.now()}-${Math.random()}`);
    this.push(account);
  }

  /**
   * Odešle neodeslanou volbu účtu; `false`, když žádná není. Zápisy jdou vždy po jednom: zrušený
   * požadavek může na serveru doběhnout i po novějším a vrátit starou zemi. Volba udělaná během
   * zápisu se pošle hned po něm. Mezi záložkami drží pořadí Web Locks.
   */
  private push(account: string): boolean {
    const pending = localStorage.getItem(pendingKey(account));
    if (pending === null) return false;
    // Rozběhnuté načtení by přineslo hodnotu z doby před volbou.
    this.syncSubscription?.unsubscribe();
    this.country.set(pending.split(':')[0]);
    if (this.pushing) return true;
    this.pushing = true;
    const locks: LockManager | undefined = navigator.locks;
    if (!locks) {
      this.send(account, (sent) => this.onSent(sent));
      return true;
    }
    // Odmítnutý zámek platí za neúspěšný pokus o tuhle volbu — jinak by se opakoval bez konce.
    let sent: string | null = pending;
    locks
      .request(
        'kac.country',
        () =>
          new Promise<void>((resolve) =>
            this.send(account, (value) => {
              sent = value;
              resolve();
            }),
          ),
      )
      .catch(() => undefined)
      .then(() => this.onSent(sent));
    return true;
  }

  /** Hodnota se čte až tady — při čekání na zámek ji mohla jiná záložka změnit nebo odeslat. */
  private send(account: string, done: (sent: string | null) => void): void {
    const pending = localStorage.getItem(pendingKey(account));
    if (pending === null || this.auth.accountUid() !== account) {
      done(null);
      return;
    }
    const country = pending.split(':')[0];
    this.country.set(country);
    this.viewerService
      .setLocale(this.languageService.lang(), country)
      .pipe(take(1))
      .subscribe({
        next: () => {
          if (localStorage.getItem(pendingKey(account)) === pending) {
            localStorage.removeItem(pendingKey(account));
          }
          done(pending);
        },
        error: () => done(pending),
      });
  }

  private onSent(sent: string | null): void {
    this.pushing = false;
    const syncAgain = this.syncAfterPush;
    this.syncAfterPush = false;
    const account = this.auth.accountUid();
    if (account === null) return;
    const pending = localStorage.getItem(pendingKey(account));
    // Neúspěšný zápis téže volby se hned neopakuje, počká na síť nebo návrat na záložku.
    if (pending !== null && pending !== sent) this.push(account);
    else if (syncAgain) this.sync();
  }

  private loadCountries(): void {
    const document = graphql(`
      query Countries {
        countries {
          code
          currency
          defaultLocale
        }
      }
    `);
    this.graphQl
      .execute(document)
      .pipe(map((data) => data.countries))
      .subscribe({
        next: (list) => this.countries.set(list),
        // Číselník je jen doplněk (select options, currencyForCountry fallback zůstává
        // statický) — výpadek dotazu appku nesmí zablokovat.
        error: () => {},
      });
  }
}
