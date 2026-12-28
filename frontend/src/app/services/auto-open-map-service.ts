import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'kvalita-cena.auto-open-map';

/**
 * Smí se mapa ve formuláři obchodu otevřít sama, když se poloha dohledá bez kliknutí? Výchozí je
 * NE: otevření mapy stahuje dlaždice přímo z prohlížeče a poskytovatel při tom vidí IP uživatele
 * (docs/soukromi.md, „Mapové dlaždice"), zapnout to proto musí uživatel sám v Nastavení. Volba
 * zůstává v zařízení. Mobilní protějšek: ui/settings/AutoOpenMapStore.kt.
 */
@Injectable({ providedIn: 'root' })
export class AutoOpenMapService {
  readonly enabled = signal(localStorage.getItem(STORAGE_KEY) === 'true');

  setEnabled(value: boolean): void {
    this.enabled.set(value);
    if (value) localStorage.setItem(STORAGE_KEY, 'true');
    else localStorage.removeItem(STORAGE_KEY);
  }
}
