import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const STORAGE_KEY = 'kvalita-cena.auto-open-map';

/**
 * Smí se mapa ve formuláři obchodu otevřít sama, když se poloha dohledá bez kliknutí? Výchozí je
 * NE: otevření mapy stahuje dlaždice přímo z prohlížeče a poskytovatel při tom vidí IP uživatele
 * (docs/soukromi.md, „Mapové dlaždice"), zapnout to proto musí uživatel sám v Nastavení. Volba
 * zůstává v zařízení. Mobilní protějšek: ui/settings/AutoOpenMapStore.kt.
 */
@Injectable({ providedIn: 'root' })
export class AutoOpenMapService {
  readonly enabled = signal(readStored());

  constructor() {
    // Přepínač v Nastavení má odpovídat i volbě z jiné záložky (`key` null = smazané úložiště).
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) this.enabled.set(readStored());
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  /**
   * Svolení platné právě teď. Čte se znovu z úložiště, ne ze signálu: odvolání v jiné záložce
   * musí platit hned, i kdyby událost `storage` ještě nedorazila.
   */
  isAllowedNow(): boolean {
    this.enabled.set(readStored());
    return this.enabled();
  }

  setEnabled(value: boolean): void {
    this.enabled.set(value);
    if (value) localStorage.setItem(STORAGE_KEY, 'true');
    else localStorage.removeItem(STORAGE_KEY);
  }
}

function readStored(): boolean {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}
