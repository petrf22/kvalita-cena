import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountChangedError, AuthService, accountUidOf } from './auth-service';
import { TokenResponse } from '../models/auth';

/**
 * Hlídání expirace access tokenu — kvůli němu appka přestala tvrdit "přihlášen" a přitom být
 * pro server anonym (prošlý token server tiše odbaví jako anonymní request, viz AuthService).
 * Mobilní protějšek téhle logiky: `auth/AccessTokenExpiryTest.kt`.
 */
describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let now: number;

  const tokenResponse = (accessToken: string, expiresInSec = 600): TokenResponse => ({
    accessToken,
    refreshToken: null,
    newUser: false,
    expiresInSec,
  });

  /** Přihlásí službu tak, jako by doběhl start appky (`authInitializer`). */
  const login = (accessToken: string, expiresInSec = 600) => {
    service.refresh().subscribe();
    http.expectOne('/api/auth/refresh').flush(tokenResponse(accessToken, expiresInSec));
  };

  beforeEach(() => {
    now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('anonyma nezdržuje ani jedním requestem navíc', async () => {
    await expect(firstValue(service.validAccessToken())).resolves.toBeNull();
  });

  it('platný token vrací beze změny, bez volání serveru', async () => {
    login('token-1');
    now += 60_000;
    await expect(firstValue(service.validAccessToken())).resolves.toBe('token-1');
  });

  it('token po vypršení obnoví dřív, než s ním vyrazí na server', async () => {
    login('token-1', 600);
    now += 600_001;

    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse('token-2'));
    await expect(result).resolves.toBe('token-2');
  });

  /** Jádro opravy: token, kterému zbývá míň než rezerva, by mohl vypršet cestou na server. */
  it('obnoví token i těsně před vypršením', async () => {
    login('token-1', 600);
    now += 600_000 - 30_000;

    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse('token-2'));
    await expect(result).resolves.toBe('token-2');
  });

  it('souběžné požadavky obnoví token jen jednou (refresh token na serveru rotuje)', async () => {
    login('token-1', 600);
    now += 600_001;

    const first = firstValue(service.validAccessToken());
    const second = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse('token-2'));

    await expect(first).resolves.toBe('token-2');
    await expect(second).resolves.toBe('token-2');
  });

  it('odmítnutá obnova (401) session zruší, ať isLoggedIn nelže', async () => {
    login('token-1', 600);
    now += 600_001;

    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(result).resolves.toBeNull();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('výpadek sítě uživatele NEodhlásí', async () => {
    login('token-1', 600);
    now += 600_001;

    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').error(new ProgressEvent('error'));

    await expect(result).resolves.toBeNull();
    expect(service.isLoggedIn()).toBe(true);
  });

  /**
   * Uspání stroje: `Date.now()` se posune, `performance.now()` ne. Kdyby se expirace počítala
   * z monotonních hodin prohlížeče, zavřené a po půl hodině otevřené víko by nechalo appku
   * poslat dávno prošlý token a server by ji odbavil jako anonyma.
   */
  it('po uspání stroje pozná, že token mezitím vypršel', async () => {
    login('token-1', 600);
    now += 30 * 60 * 1000;

    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse('token-2'));
    await expect(result).resolves.toBe('token-2');
  });

  /** Server, který pole ještě neposílá (rolling deploy), nesmí shodit expiraci na NaN —
   *  jinak by KAŽDÝ request rotoval refresh token a souběžné rotace odhlásí uživatele. */
  it('server bez expiresInSec nezpůsobí obnovu při každém požadavku', async () => {
    service.refresh().subscribe();
    http
      .expectOne('/api/auth/refresh')
      .flush({ accessToken: 'token-1', refreshToken: null, newUser: false });

    await expect(firstValue(service.validAccessToken())).resolves.toBe('token-1');
  });

  const jwt = (sub: string, n = 0) => `x.${btoa(JSON.stringify({ sub, n }))}.x`;

  it('opožděná obnova po odhlášení session neoživí', async () => {
    login(jwt('a'));
    now += 600_001;
    const result = firstValue(service.validAccessToken());
    const refresh = http.expectOne('/api/auth/refresh');
    service.logout().subscribe();
    http.expectOne('/api/auth/logout').flush(null);

    refresh.flush(tokenResponse(jwt('a', 1)));
    await expect(result).resolves.toBeNull();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('opožděné odmítnutí staré obnovy nezruší nové přihlášení', async () => {
    login(jwt('a'));
    now += 600_001;
    const result = firstValue(service.validAccessToken());
    const refresh = http.expectOne('/api/auth/refresh');
    service.logout().subscribe();
    http.expectOne('/api/auth/logout').flush(null);
    service.verifyOtp('c', '123456', 'a@example.com', true).subscribe();
    http.expectOne('/api/auth/otp/verify').flush(tokenResponse(jwt('b')));

    refresh.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toBeInstanceOf(AccountChangedError);
    expect(service.accountUid()).toBe('b');
  });

  it('požadavek jednoho účtu nepustí s tokenem jiného', async () => {
    login(jwt('a'));
    now += 600_001;
    const result = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse(jwt('b')));
    await expect(result).rejects.toBeInstanceOf(AccountChangedError);
    // Session už patří B a další požadavky jedou normálně pod ním.
    await expect(firstValue(service.validAccessToken())).resolves.toBe(jwt('b'));
    await expect(firstValue(service.recoverFromUnauthorized(jwt('a')))).rejects.toBeInstanceOf(
      AccountChangedError,
    );
  });

  it('nerotuje znovu, když token mezitím obnovil jiný požadavek', async () => {
    login('token-1', 600);
    now += 600_001;

    // Jeden požadavek obnovu dokončí…
    const refreshed = firstValue(service.validAccessToken());
    http.expectOne('/api/auth/refresh').flush(tokenResponse('token-2'));
    await expect(refreshed).resolves.toBe('token-2');

    // …a druhý se teprve teď vrací se svojí 401 na starý token.
    await expect(firstValue(service.recoverFromUnauthorized('token-1'))).resolves.toBe(true);
  });
});

function firstValue<T>(source: Observable<T>): Promise<T> {
  return firstValueFrom(source);
}

describe('accountUidOf', () => {
  const token = (payload: object) =>
    `h.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;

  it('reads the subject of the access token', () => {
    expect(accountUidOf(token({ sub: '4b0c-uid', tv: 1 }))).toBe('4b0c-uid');
  });

  it('is null for anonymous and empty for an unreadable token', () => {
    expect(accountUidOf(null)).toBeNull();
    expect(accountUidOf('not-a-jwt')).toBe('');
  });
});
