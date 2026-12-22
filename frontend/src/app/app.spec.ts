import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { CountryService } from './services/country-service';
import { App } from './app';
import { icons } from './icons-provider';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // provideNzIcons je potřeba, protože hlavička teď má menu s ikonami (search/setting/user) —
      // bez registrace by NzIconModule na neznámý typ shodil test (IconNotFoundError).
      // TranslocoTestingModule dodá TranslocoService bez nutnosti reálného HTTP načtení bundlů
      // (app.html teď menu popisky bere přes `| transloco`, viz docs/lokalizace.md).
      imports: [
        App,
        TranslocoTestingModule.forRoot({
          langs: {
            cs: {
              nav: {
                search: 'Hledání',
                price: 'Zadat cenu',
                settings: 'Nastavení',
                account: 'Účet',
                login: 'Přihlášení',
              },
              footer: {
                about: 'O aplikaci',
                terms: 'Podmínky užití',
                privacy: 'Zásady ochrany osobních údajů',
              },
            },
          },
          translocoConfig: { availableLangs: ['cs'], defaultLang: 'cs' },
        }),
      ],
      providers: [
        { provide: CountryService, useValue: {} },
        provideRouter([]),
        provideHttpClient(),
        provideNzIcons(icons),
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render app title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-title')?.textContent).toContain('Kvalita a cena');
  });

  it('should render footer links to about/feedback/terms/privacy/changelog on every page', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const links = Array.from(compiled.querySelectorAll('.app-footer a')) as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('routerLink'))).toEqual([
      '/about',
      '/feedback',
      '/terms',
      '/privacy',
      '/changelog',
    ]);
  });
});
