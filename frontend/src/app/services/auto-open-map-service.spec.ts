import { AutoOpenMapService } from './auto-open-map-service';

describe('AutoOpenMapService', () => {
  beforeEach(() => localStorage.removeItem('kvalita-cena.auto-open-map'));
  afterEach(() => localStorage.removeItem('kvalita-cena.auto-open-map'));

  it('bez volby uživatele je vypnuté', () => {
    expect(new AutoOpenMapService().enabled()).toBe(false);
  });

  it('volba přežije nové načtení a jde vrátit', () => {
    new AutoOpenMapService().setEnabled(true);
    const reloaded = new AutoOpenMapService();
    expect(reloaded.enabled()).toBe(true);
    reloaded.setEnabled(false);
    expect(new AutoOpenMapService().enabled()).toBe(false);
  });
});
