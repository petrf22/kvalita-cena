import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth-service';
import { LoginPage } from './login-page';

describe('LoginPage — návrat po přihlášení', () => {
  function loginWith(params: Record<string, string>) {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { cs: {} } })],
      providers: [
        LoginPage,
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
        {
          provide: AuthService,
          useValue: {
            requestOtp: () => of({ challengeUid: 'c', resendAfterSec: 60 }),
            verifyOtp: () => of({}),
          },
        },
      ],
    });
    const page = TestBed.inject(LoginPage);
    page['email'].set('jan.novak@example.com');
    page['consentGiven'].set(true);
    page.requestCode();
    page['code'].set('123456');
    page.verifyCode();
    return navigateByUrl;
  }

  it('vrátí se na stránku, ze které přišel', () => {
    expect(loginWith({ returnUrl: '/receipts/2' })).toHaveBeenCalledWith('/receipts/2');
  });

  it('bez returnUrl jde na úvod', () => {
    expect(loginWith({})).toHaveBeenCalledWith('/');
  });
});
