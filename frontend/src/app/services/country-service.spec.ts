import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth-service';
import { ConnectivityService } from './connectivity-service';
import { CountryService } from './country-service';
import { GraphQlService } from './graphql-service';
import { LanguageService } from './language-service';
import { ViewerService } from './viewer-service';

const STORAGE_KEY = 'kac.country';

/**
 * CountryService má několik reálných závislostí (HTTP dotaz na countries(), AuthService,
 * LanguageService, ViewerService) — nahrazujeme je lehkými fakes, aby test izoloval jen
 * logiku CountryService samotné (localStorage, no-op na nezměněnou hodnotu, kdy se volá
 * setLocale). HttpClientTestingModule tady nejde použít — Angular 22 unit-test builder
 * (@angular/build:unit-test, viz CLAUDE.md) běží bez JIT compileru, který BrowserXhr
 * z HttpClientTesting vyžaduje.
 */
describe('CountryService', () => {
  let setLocaleCalls: Array<[string, string | undefined]>;
  let initCalls: string[];
  let loggedIn: boolean;
  let accountCountry: string | null;
  let me: () => Observable<{ country: string | null } | null>;
  let offline: boolean;
  let reconnected: Subject<void>;

  beforeEach(() => {
    localStorage.clear();
    setLocaleCalls = [];
    initCalls = [];
    loggedIn = false;
    accountCountry = null;
    me = () => of({ country: accountCountry });
    offline = false;
    reconnected = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [
        { provide: GraphQlService, useValue: { execute: () => of({ countries: [] }) } },
        {
          provide: ViewerService,
          useValue: {
            me: () => me(),
            initializeCountry: (_: string, country: string) => {
              initCalls.push(country);
              if (offline) return throwError(() => new Error('offline'));
              accountCountry ??= country;
              return of({ country: accountCountry });
            },
            setLocale: (locale: string, country?: string) => {
              setLocaleCalls.push([locale, country]);
              if (offline) return throwError(() => new Error('offline'));
              accountCountry = country ?? accountCountry;
              return of({ locale, country: country ?? null });
            },
          },
        },
        { provide: AuthService, useValue: { accountUid: () => (loggedIn ? 'u1' : null) } },
        { provide: ConnectivityService, useValue: { reconnected$: reconnected } },
        { provide: LanguageService, useValue: { lang: () => 'cs' } },
      ],
    });
  });

  it('defaults to a country derived from the current language when nothing was chosen before', () => {
    localStorage.setItem('kac.lang', 'cs');
    const service = TestBed.inject(CountryService);
    expect(service.country()).toBe('CZ');
  });

  it('restores a previously chosen country on construction', () => {
    localStorage.setItem(STORAGE_KEY, 'SK');
    const service = TestBed.inject(CountryService);
    expect(service.country()).toBe('SK');
  });

  it('persists the choice to localStorage', () => {
    const service = TestBed.inject(CountryService);
    service.setCountry('PL');
    TestBed.tick();
    expect(localStorage.getItem(STORAGE_KEY)).toBe('PL');
  });

  it('ignores setting the same country again (no-op, does not call setLocale)', () => {
    localStorage.setItem(STORAGE_KEY, 'SK');
    const service = TestBed.inject(CountryService);
    service.setCountry('SK');
    expect(setLocaleCalls).toEqual([]);
  });

  it('anonymous user only changes the local preference, never calls setLocale', () => {
    loggedIn = false;
    const service = TestBed.inject(CountryService);
    service.setCountry('PL');
    expect(service.country()).toBe('PL');
    expect(setLocaleCalls).toEqual([]);
  });

  it('logged-in user also pushes the choice to the server via setLocale', () => {
    loggedIn = true;
    const service = TestBed.inject(CountryService);
    accountCountry = 'CZ';
    service.setCountry('PL');
    expect(setLocaleCalls).toEqual([['cs', 'PL']]);
  });

  it('adopts the country another device saved to the account', () => {
    loggedIn = true;
    accountCountry = 'SK';
    localStorage.setItem(STORAGE_KEY, 'CZ');
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    expect(service.country()).toBe('SK');
    expect(setLocaleCalls).toEqual([]);
  });

  it('fills an account without a country from this device', () => {
    loggedIn = true;
    localStorage.setItem(STORAGE_KEY, 'PL');
    TestBed.inject(CountryService);
    TestBed.tick();
    expect(initCalls).toEqual(['PL']);
    expect(setLocaleCalls).toEqual([]);
  });

  it('a failed initialization never overwrites a country chosen elsewhere', () => {
    loggedIn = true;
    offline = true;
    localStorage.setItem(STORAGE_KEY, 'CZ');
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    offline = false;
    accountCountry = 'SK';
    reconnected.next();
    expect(service.country()).toBe('SK');
    expect(setLocaleCalls).toEqual([]);
  });

  it('adopts the country another device saved while this one was initializing', () => {
    loggedIn = true;
    me = () => {
      accountCountry = 'SK';
      return of({ country: null });
    };
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    expect(service.country()).toBe('SK');
  });

  it('a rejected lock is one failed attempt, not an endless loop', async () => {
    const request = vi.fn(() => Promise.reject(new Error('denied')));
    vi.stubGlobal('navigator', { locks: { request }, languages: ['cs'], onLine: true });
    try {
      loggedIn = true;
      accountCountry = 'CZ';
      const service = TestBed.inject(CountryService);
      TestBed.tick();
      service.setCountry('PL');
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(request).toHaveBeenCalledTimes(1);
      reconnected.next();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(request).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps an offline choice and sends it after reconnecting instead of adopting the old value', () => {
    loggedIn = true;
    accountCountry = 'SK';
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    offline = true;
    service.setCountry('PL');
    offline = false;
    reconnected.next();
    expect(service.country()).toBe('PL');
    expect(accountCountry).toBe('PL');
    reconnected.next();
    expect(service.country()).toBe('PL');
    expect(setLocaleCalls).toHaveLength(2);
  });

  it('finishes the choice another tab left pending instead of its own old country', () => {
    loggedIn = true;
    accountCountry = 'SK';
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    localStorage.setItem('kac.country.pending.u1', 'PL:other-tab');
    reconnected.next();
    expect(accountCountry).toBe('PL');
    expect(service.country()).toBe('PL');
    expect(localStorage.getItem('kac.country.pending.u1')).toBeNull();
  });

  it('confirming an older request does not drop a newer pending choice', () => {
    loggedIn = true;
    accountCountry = 'SK';
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    const slow = new Subject<unknown>();
    TestBed.inject(ViewerService).setLocale = (() => slow) as never;
    service.setCountry('PL');
    localStorage.setItem('kac.country.pending.u1', 'DE:newer');
    slow.next({});
    expect(localStorage.getItem('kac.country.pending.u1')).toBe('DE:newer');
  });

  it('waits for the write of another tab and then sends the newest choice', async () => {
    let release = () => {};
    const otherTab = new Promise<void>((resolve) => (release = resolve));
    const locks = { request: (_: string, run: () => Promise<void>) => otherTab.then(run) };
    vi.stubGlobal('navigator', { locks, languages: ['cs'], onLine: true });
    try {
      loggedIn = true;
      accountCountry = 'CZ';
      const service = TestBed.inject(CountryService);
      TestBed.tick();
      service.setCountry('PL');
      expect(setLocaleCalls).toEqual([]);
      // Uživatel mezitím vybral v druhé záložce něco jiného.
      localStorage.setItem('kac.country.pending.u1', 'DE:other-tab');
      release();
      await new Promise((resolve) => setTimeout(resolve));
      expect(setLocaleCalls).toEqual([['cs', 'DE']]);
      expect(service.country()).toBe('DE');
      expect(localStorage.getItem('kac.country.pending.u1')).toBeNull();
      service.setCountry('SK');
      await new Promise((resolve) => setTimeout(resolve));
      expect(accountCountry).toBe('SK');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('never has two writes in flight, the last choice is written last', () => {
    loggedIn = true;
    accountCountry = 'CZ';
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    const sent: Array<{ country: string; response: Subject<unknown> }> = [];
    TestBed.inject(ViewerService).setLocale = ((_: string, country: string) => {
      const response = new Subject<unknown>();
      sent.push({ country, response });
      return response;
    }) as never;

    service.setCountry('PL');
    service.setCountry('DE');
    service.setCountry('SK');
    reconnected.next();
    expect(sent.map((s) => s.country)).toEqual(['PL']);

    sent[0].response.next({});
    expect(sent.map((s) => s.country)).toEqual(['PL', 'SK']);
    expect(service.country()).toBe('SK');
    sent[1].response.next({});
    expect(sent).toHaveLength(2);
    expect(localStorage.getItem('kac.country.pending.u1')).toBeNull();
  });

  it('offers known countries when the list fails and loads it again after reconnecting', () => {
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    expect(service.countryCodes()).toContain('SK');
    TestBed.inject(GraphQlService).execute = (() =>
      of({ countries: [{ code: 'CZ' }, { code: 'XX' }] })) as never;
    reconnected.next();
    expect(service.countryCodes()).toEqual(['CZ', 'XX']);
  });

  it('a choice made while the account is loading wins over the late response', () => {
    loggedIn = true;
    const late = new Subject<{ country: string | null }>();
    me = () => late;
    const service = TestBed.inject(CountryService);
    TestBed.tick();
    service.setCountry('PL');
    late.next({ country: 'SK' });
    expect(service.country()).toBe('PL');
  });
});
