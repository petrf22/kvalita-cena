import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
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
  let loggedIn: boolean;
  let accountCountry: string | null;
  let me: () => Observable<{ country: string | null } | null>;
  let offline: boolean;
  let reconnected: Subject<void>;

  beforeEach(() => {
    localStorage.clear();
    setLocaleCalls = [];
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
    expect(setLocaleCalls).toEqual([['cs', 'PL']]);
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
