import { TestBed } from '@angular/core/testing';
import { AutoOpenMapService } from './auto-open-map-service';

const KEY = 'kvalita-cena.auto-open-map';

describe('AutoOpenMapService', () => {
  const load = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(AutoOpenMapService);
  };

  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => localStorage.removeItem(KEY));

  it('bez volby uživatele je vypnuté', () => {
    const service = load();
    expect(service.enabled()).toBe(false);
    expect(service.isAllowedNow()).toBe(false);
  });

  it('volba přežije nové načtení a jde vrátit', () => {
    load().setEnabled(true);
    const reloaded = load();
    expect(reloaded.enabled()).toBe(true);
    reloaded.setEnabled(false);
    expect(load().enabled()).toBe(false);
  });

  it('odvolání v jiné záložce platí hned, i bez události', () => {
    const service = load();
    service.setEnabled(true);
    localStorage.removeItem(KEY);
    expect(service.isAllowedNow()).toBe(false);
  });

  it('změna z jiné záložky se promítne do přepínače', () => {
    const service = load();
    localStorage.setItem(KEY, 'true');
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(service.enabled()).toBe(true);
  });
});
