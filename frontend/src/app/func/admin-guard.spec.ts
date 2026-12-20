import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Observable, firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../services/auth-service';
import { ViewerService } from '../services/viewer-service';
import { adminGuard } from './admin-guard';

type GuardResult = boolean | UrlTree;

/** Guard jen řídí zobrazení — role se ptá serveru (`me`), výpadek navigaci neblokuje. */
describe('adminGuard', () => {
  let loggedIn: boolean;
  let me: () => Observable<unknown>;

  async function run(): Promise<GuardResult> {
    const state = { url: '/admin/feedback' } as RouterStateSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, state),
    );
    return (isObservable(result) ? await firstValueFrom(result) : result) as GuardResult;
  }

  function serialized(result: GuardResult): string | boolean {
    return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;
  }

  beforeEach(() => {
    loggedIn = true;
    me = () => of({ admin: true });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isLoggedIn: () => loggedIn } },
        { provide: ViewerService, useValue: { me: () => me() } },
      ],
    });
  });

  it('lets an admin in', async () => {
    expect(await run()).toBe(true);
  });

  it('sends an anonymous visitor to login and back', async () => {
    loggedIn = false;
    expect(serialized(await run())).toBe('/login?returnUrl=%2Fadmin%2Ffeedback');
  });

  it('sends a signed-in non-admin to the start page', async () => {
    me = () => of({ admin: false });
    expect(serialized(await run())).toBe('/');
  });

  it('treats a session the server no longer accepts as anonymous', async () => {
    me = () => of(null);
    expect(serialized(await run())).toBe('/login?returnUrl=%2Fadmin%2Ffeedback');
  });

  it('does not block navigation when the role cannot be checked (offline)', async () => {
    me = () => throwError(() => new Error('offline'));
    expect(await run()).toBe(true);
  });
});
