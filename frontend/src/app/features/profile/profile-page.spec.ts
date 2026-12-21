import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenInterceptor } from '../../func/token-interceptor';
import { AuthService } from '../../services/auth-service';
import { ProfilePage } from './profile-page';

/** Refresh cookie je společná pro celý prohlížeč — v jiné záložce se může přihlásit někdo jiný. */
describe('ProfilePage — výměna účtu pod otevřeným formulářem', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let page: ProfilePage;
  let now = 1_000_000;

  const token = (sub: string) => ({
    accessToken: `x.${btoa(JSON.stringify({ sub }))}.x`,
    expiresInSec: 600,
  });
  const me = (name: string) => ({
    data: {
      me: {
        displayName: name,
        profile: { firstName: name, loginEmail: `${name}@example.com`, visibleFields: [] },
      },
    },
  });

  beforeEach(() => {
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { cs: {} } })],
      providers: [
        ProfilePage,
        provideHttpClient(withInterceptors([tokenInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.refresh().subscribe();
    http.expectOne('/api/auth/refresh').flush(token('a'));
    page = TestBed.inject(ProfilePage);
    TestBed.tick();
    http.expectOne('/graphql').flush(me('anna'));
    expect(page['firstName']()).toBe('anna');
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('po převzetí jiného účtu zahodí údaje předchozího a načte nové', () => {
    auth.refresh().subscribe();
    http.expectOne('/api/auth/refresh').flush(token('b'));
    TestBed.tick();
    expect(page['firstName']()).toBe('');
    http.expectOne('/graphql').flush(me('bert'));
    expect(page['firstName']()).toBe('bert');
  });

  it('uložení, které samo vyvolá obnovu na jiný účet, údaje neodešle', () => {
    now += 600_001;
    page.save();
    http.expectOne('/api/auth/refresh').flush(token('b'));
    http.expectNone('/graphql');
    TestBed.tick();
    const request = http.expectOne('/graphql');
    expect(request.request.body.query).toContain('query Me');
    request.flush(me('bert'));
    expect(page['displayName']()).toBe('bert');
    expect(page['saving']()).toBe(false);
  });
});
