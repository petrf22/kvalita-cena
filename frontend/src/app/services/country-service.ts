import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, map } from 'rxjs';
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
/** Účet (`accountUid`), kterému se ještě nepodařilo poslat zemi zvolenou na tomhle zařízení. */
const PENDING_KEY = 'kac.country.pending';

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
  private pushSubscription: Subscription | null = null;

  readonly country = signal<string>(readInitialCountry());
  /** Číselník ze serveru (app.i18n.country-currency/country-locale) — prázdné, dokud dotaz nedoběhne. */
  readonly countries = signal<CountryOption[]>([]);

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
      .subscribe(() => this.sync());
    const onVisible = () => {
      if (document.visibilityState === 'visible') this.sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
  }

  setCountry(country: string): void {
    if (country === this.country()) return;
    this.country.set(country);
    this.push();
  }

  /** Srovná zemi s účtem — viz popis třídy. Výpadek se tiše přejde, zkusí se to příště. */
  private sync(): void {
    this.syncSubscription?.unsubscribe();
    const account = this.auth.accountUid();
    if (account === null) return;
    if (localStorage.getItem(PENDING_KEY) === account) {
      this.push();
      return;
    }
    this.syncSubscription = this.viewerService.me().subscribe({
      next: (viewer) => {
        if (!viewer || this.auth.accountUid() !== account) return;
        if (viewer.country) this.country.set(viewer.country);
        else this.push();
      },
      error: () => undefined,
    });
  }

  private push(): void {
    // Rozběhnuté načtení by přineslo hodnotu z doby před volbou.
    this.syncSubscription?.unsubscribe();
    this.pushSubscription?.unsubscribe();
    const account = this.auth.accountUid();
    if (account === null) return;
    localStorage.setItem(PENDING_KEY, account);
    this.pushSubscription = this.viewerService
      .setLocale(this.languageService.lang(), this.country())
      .subscribe({
        next: () => localStorage.removeItem(PENDING_KEY),
        error: () => undefined,
      });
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
