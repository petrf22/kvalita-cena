import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { AutoOpenMapService } from '../../services/auto-open-map-service';
import {
  DISPLAY_CURRENCIES,
  DisplayCurrency,
  DisplayCurrencyService,
} from '../../services/display-currency-service';
import { CountryService } from '../../services/country-service';
import { FeedbackService } from '../../services/feedback-service';
import { AppLang, LanguageService } from '../../services/language-service';
import { KNOWN_COUNTRIES } from '../../shared/known-countries';

/** Endonyma — jazyk se vždy zobrazuje svým vlastním jménem, nikdy se nepřekládá (docs/lokalizace.md). */
const LANGUAGE_OPTIONS: { value: AppLang; label: string }[] = [
  { value: 'cs', label: 'Čeština' },
  { value: 'sk', label: 'Slovenčina' },
  { value: 'en', label: 'English' },
  { value: 'pl', label: 'Polski' },
  { value: 'de', label: 'Deutsch' },
];

/**
 * Stránka "Nastavení" — jen samotné nastavování (jazyk/země/měna). Odkazy na "O aplikaci" a
 * právní dokumenty odsud byly přesunuty do patičky (`app.html`), jsou vidět na každé stránce.
 * Karta se zdroji dat (ODbL požadavek "UI vždy uvede zdroj", docs/datovy-model.md) a řádek
 * s verzí appky jsou na `features/about`. Přepínač jazyka (docs/lokalizace.md) je jediné místo
 * v appce, kde jde volba jazyka nastavit ručně — jinak se odvozuje z localStorage/
 * navigator.languages (LanguageService.readInitialLang).
 *
 * Přepínač zobrazovací měny (docs/lokalizace.md, "Kurzovní lístek a zobrazovací měna") je
 * druhá, nezávislá volba — `null` (měna obchodu) je výchozí, appka pak vůbec neposílá
 * X-Display-Currency a nic nepřepočítává (DisplayCurrencyService).
 * Automatické otevření mapy je výchozí vypnuté kvůli soukromí (AutoOpenMapService).
 * Pod volbami je odkaz na zpětnou vazbu s odznakem nepřečtených odpovědí správce — stejný
 * odznak má položka „Nastavení" v menu (app.html), ať uživatel ví, kam kliknout. Mobilní
 * protějšek: mobile ui/settings/SettingsScreen.kt.
 */
@Component({
  selector: 'app-settings-page',
  imports: [
    FormsModule,
    RouterLink,
    NzBadgeModule,
    NzButtonModule,
    NzFormModule,
    NzIconModule,
    NzSelectModule,
    NzSwitchModule,
    TranslocoDirective,
  ],
  providers: [provideTranslocoScope('settings')],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.css',
})
export class SettingsPage {
  private readonly transloco = inject(TranslocoService);

  protected readonly language = inject(LanguageService);
  protected readonly languageOptions = LANGUAGE_OPTIONS;
  protected readonly countryService = inject(CountryService);
  protected readonly countryOptions = computed(() => {
    const fromServer = this.countryService.countries().map((c) => c.code);
    return fromServer.length > 0 ? fromServer : KNOWN_COUNTRIES;
  });
  protected readonly displayCurrency = inject(DisplayCurrencyService);
  protected readonly currencyOptions = DISPLAY_CURRENCIES;
  protected readonly autoOpenMap = inject(AutoOpenMapService);
  protected readonly feedback = inject(FeedbackService);

  onLanguageChange(lang: AppLang): void {
    void this.language.setLang(lang);
  }

  onCountryChange(country: string): void {
    this.countryService.setCountry(country);
  }

  /** Appka zatím zná jména jen pro CZ/SK/PL — chybějící překlad zobrazí rovnou kód země. */
  protected countryOptionLabel(code: string): string {
    const key = `settings.country.${code}`;
    const translated = this.transloco.translate(key);
    return translated === key ? code : translated;
  }

  onCurrencyChange(currency: DisplayCurrency | null): void {
    this.displayCurrency.setCurrency(currency);
  }
}
