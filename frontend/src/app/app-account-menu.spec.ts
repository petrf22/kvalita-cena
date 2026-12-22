import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';
import { CountryService } from './services/country-service';
import { App } from './app';
import { anonymousGuard } from './func/auth-guard';
import { icons } from './icons-provider';
import { AdminFeedbackService } from './services/admin-feedback-service';
import { AuthService } from './services/auth-service';
import { FeedbackService } from './services/feedback-service';
import { NoticeFeedService } from './services/notice-feed-service';
import { ReceiptService } from './services/receipt-service';
import { ViewerService } from './services/viewer-service';

@Component({ template: '' })
class EmptyPage {}

describe('Menu „Účet"', () => {
  const isLoggedIn = signal(true);
  const accountUid = signal<string | null>('a');
  let me: () => Observable<unknown>;
  let logout: () => Observable<void>;

  const viewer = (roles: object = {}) => ({
    publicHandle: 'Sýkorka 42',
    displayName: 'Testovací jméno',
    moderator: false,
    admin: false,
    ...roles,
  });

  beforeEach(async () => {
    isLoggedIn.set(true);
    accountUid.set('a');
    me = () => of(viewer());
    logout = () => of(undefined);
    await TestBed.configureTestingModule({
      imports: [App, TranslocoTestingModule.forRoot({ langs: { cs: {} } })],
      providers: [
        { provide: CountryService, useValue: {} },
        provideRouter([
          { path: '', pathMatch: 'full', component: EmptyPage },
          { path: 'login', canActivate: [anonymousGuard], component: EmptyPage },
          { path: 'profile', component: EmptyPage },
        ]),
        provideHttpClient(),
        provideNzIcons(icons),
        { provide: AuthService, useValue: { isLoggedIn, accountUid, logout: () => logout() } },
        { provide: ViewerService, useValue: { me: () => me() } },
        { provide: AdminFeedbackService, useValue: { unreadCount: () => of(3) } },
        { provide: ReceiptService, useValue: { unseenCount: signal(0) } },
        { provide: NoticeFeedService, useValue: { newCount: signal(0) } },
        { provide: FeedbackService, useValue: { unreadCount: signal(0) } },
      ],
    }).compileComponents();
  });

  // Dropdown ng-zorro otevírá s prodlevou 150 ms.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 250));

  async function open() {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.app-account-trigger') as HTMLElement;
    trigger.click();
    await settle();
    await fixture.whenStable();
    return { fixture, trigger };
  }

  const menu = () => document.querySelector('.account-menu');
  const links = () =>
    Array.from(menu()?.querySelectorAll('a') ?? []).map((a) => a.getAttribute('href'));

  it('nepřihlášenému nabídne odkaz na přihlášení, ne nabídku', async () => {
    isLoggedIn.set(false);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.app-account-trigger')).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-menu').textContent).toContain('nav.login');
  });

  it('běžnému uživateli ukáže identitu a položky bez administrace', async () => {
    const { trigger } = await open();
    expect(menu()?.textContent).toContain('Sýkorka 42');
    expect(menu()?.textContent).toContain('Testovací jméno');
    expect(links()).toEqual(['/profile', '/my', '/receipts']);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.classList).not.toContain('ant-menu-item-selected');
  });

  it('moderátorovi přidá moderaci', async () => {
    me = () => of(viewer({ moderator: true }));
    await open();
    expect(links()).toEqual(['/profile', '/my', '/receipts', '/moderation']);
  });

  it('správci přidá administraci s odznakem', async () => {
    me = () => of(viewer({ admin: true }));
    await open();
    expect(links()).toEqual([
      '/profile',
      '/my',
      '/receipts',
      '/admin/feedback',
      '/admin/leaflet-sources',
      '/admin/chains',
    ]);
    expect(menu()?.querySelector('.account-menu-badge')).not.toBeNull();
  });

  it('offline ponechá obecné položky a odhlášení', async () => {
    me = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    await open();
    expect(links()).toEqual(['/profile', '/my', '/receipts']);
    expect(menu()?.querySelector('button')).not.toBeNull();
    expect(menu()?.querySelector('.account-menu-identity')).toBeNull();
  });

  it('po odhlášení přejde na úvod, při chybě zůstane a ohlásí ji', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/profile');
    logout = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    const { fixture, trigger } = await open();
    menu()!.querySelector('button')!.click();
    await settle();
    expect(router.url).toBe('/profile');
    expect(document.querySelector('.ant-message-error')).not.toBeNull();

    logout = () => of(undefined);
    trigger.click();
    await settle();
    await fixture.whenStable();
    menu()!.querySelector('button')!.click();
    await settle();
    expect(router.url).toBe('/');
  });

  it('po změně účtu zahodí identitu i opožděnou odpověď předchozího', async () => {
    const { fixture, trigger } = await open();
    const late = new Subject<unknown>();
    me = () => late;
    trigger.click();
    await settle();
    trigger.click();
    await settle();
    me = () => of({ ...viewer(), publicHandle: 'Brhlík 7' });
    accountUid.set('b');
    await fixture.whenStable();
    late.next(viewer({ admin: true }));
    await fixture.whenStable();
    expect(menu()?.textContent).toContain('Brhlík 7');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).not.toContain('Sýkorka 42');
    expect(links()).not.toContain('/admin/feedback');
  });

  it('klávesnicí otevře nabídku a přesune do ní fokus', async () => {
    me = () => NEVER;
    const fixture = TestBed.createComponent(App);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.app-account-trigger') as HTMLElement;
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    expect(document.activeElement?.getAttribute('href')).toBe('/profile');
  });

  it('přihlášeného z /login pošle na úvod, ne na returnUrl', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/login?returnUrl=%2Fprofile');
    expect(router.url).toBe('/');
    isLoggedIn.set(false);
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/login');
  });
});
