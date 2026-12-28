import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { StoreForm } from './store-form';
import { StoreService } from '../services/store-service';
import { AutoOpenMapService } from '../services/auto-open-map-service';
import { CountryService } from '../services/country-service';
import { DataOrigin, GeoSource, OsmLookupStatus } from '../models/generated/enums';

describe('StoreForm – propojení adresy a mapy', () => {
  const address = (city: string) => ({
    status: OsmLookupStatus.Ok,
    street: 'Hlavní 12',
    city,
    postalCode: '12345',
    country: 'CZ',
    attribution: 'OSM',
    osmRef: 'way/1',
  });
  let service: {
    reverseGeocode: ReturnType<typeof vi.fn>;
    geocode: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
  };
  let form: StoreForm;

  beforeEach(() => {
    service = { reverseGeocode: vi.fn(), geocode: vi.fn(), search: vi.fn(() => of({ items: [] })) };
    TestBed.configureTestingModule({
      providers: [
        { provide: StoreService, useValue: service },
        { provide: CountryService, useValue: { country: signal('CZ'), countries: signal([]) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      ],
    });
    form = TestBed.runInInjectionContext(() => new StoreForm());
  });

  it('po změně bodu doplní adresu a ignoruje opožděnou odpověď původního bodu', () => {
    const first = new Subject<ReturnType<typeof address>>();
    const second = new Subject<ReturnType<typeof address>>();
    service.reverseGeocode.mockReturnValueOnce(first).mockReturnValueOnce(second);
    form.onMapPointSelected({ lat: 49, lon: 15 });
    form.onMapPointSelected({ lat: 50, lon: 16 });
    second.next(address('Nové město'));
    first.next(address('Staré město'));
    expect(form['city']()).toBe('Nové město');
    expect(form['currentLat']()).toBe(50);
    expect(form['geocodeAttribution']()).toBe('OSM');
  });

  it('nepřepíše ruční úpravu provedenou během dohledávání', () => {
    const response = new Subject<ReturnType<typeof address>>();
    service.reverseGeocode.mockReturnValue(response);
    form.onMapPointSelected({ lat: 49, lon: 15 });
    form['street'].set('Moje oprava 5');
    response.next(address('Brno'));
    expect(form['street']()).toBe('Moje oprava 5');
    expect(form['city']()).toBe('Brno');
  });

  it('při neúspěšném hledání zachová vybranou polohu a pošle zemi formuláře', () => {
    service.reverseGeocode.mockReturnValue(of(address('Brno')));
    form.onMapPointSelected({ lat: 49, lon: 15 });
    form['country'].set('SK');
    service.geocode.mockReturnValue(of({ candidates: [], areas: [], attribution: 'OSM' }));
    form.geocode();
    expect(service.geocode).toHaveBeenCalledWith('Hlavní 12', 'Brno', '12345', 'SK', true);
    expect(form['currentLat']()).toBe(49);
    expect(form['locationMessage']()).toBeTruthy();
  });

  it('jediný výsledek vybere rovnou pro mapu', () => {
    const candidate = { lat: 49, lon: 15, displayName: 'Brno', osmRef: 'way/1', country: 'CZ' };
    service.geocode.mockReturnValue(of({ candidates: [candidate], areas: [], attribution: 'OSM' }));
    service.reverseGeocode.mockReturnValue(of(address('Brno')));
    form['city'].set('Brno');
    form.geocode();
    expect(form['selectedCandidateRef']()).toEqual(candidate);
    expect(form['street']()).toBe('Hlavní 12');
  });

  it('nové hledání s víc nálezy zahodí kandidáta z předchozí adresy', () => {
    service.reverseGeocode.mockReturnValue(of(address('Praha')));
    form.selectCandidate({
      lat: 50,
      lon: 14.4,
      displayName: 'Praha 1',
      osmRef: 'way/1',
      country: 'CZ',
    });
    expect(form['currentLat']()).toBe(50);
    form['city'].set('Brno');
    service.geocode.mockReturnValue(
      of({
        candidates: [
          { lat: 49.2, lon: 16.6, displayName: 'Brno-střed', osmRef: 'way/2', country: 'CZ' },
          { lat: 49.3, lon: 16.5, displayName: 'Brno-sever', osmRef: 'way/3', country: 'CZ' },
        ],
        attribution: 'OSM',
      }),
    );
    form.geocode();
    expect(form['selectedCandidateRef']()).toBeNull();
    expect(form['currentLat']()).toBeNull();
  });

  it('ručně zvolená země přežije doplnění adresy z mapy', () => {
    form.onCountryChange('SK');
    service.reverseGeocode.mockReturnValue(of(address('Brno')));
    form.onMapPointSelected({ lat: 49, lon: 15 });
    expect(form['country']()).toBe('SK');
  });

  it('výměna bodu smaže ulici, kterou reverzní hledání pro nový bod nevrátilo', () => {
    service.reverseGeocode.mockReturnValueOnce(of(address('Brno')));
    form.onMapPointSelected({ lat: 49, lon: 15 });
    expect(form['street']()).toBe('Hlavní 12');
    service.reverseGeocode.mockReturnValueOnce(of({ ...address('Ostrava'), street: null }));
    form.onMapPointSelected({ lat: 50, lon: 16 });
    expect(form['street']()).toBe('');
    expect(form['city']()).toBe('Ostrava');
  });

  it('výpadek Nominatimu adresu nesmaže', () => {
    service.reverseGeocode.mockReturnValueOnce(of(address('Brno')));
    form.onMapPointSelected({ lat: 49, lon: 15 });
    service.reverseGeocode.mockReturnValueOnce(
      of({
        status: OsmLookupStatus.Unavailable,
        street: null,
        city: null,
        postalCode: null,
        country: null,
        osmRef: null,
        attribution: 'OSM',
      }),
    );
    form.onMapPointSelected({ lat: 50, lon: 16 });
    expect(form['street']()).toBe('Hlavní 12');
    expect(form['city']()).toBe('Brno');
    expect(form['locationMessage']()).toBe('store.location.unavailable');
  });

  it('samotné PSČ za nenalezenou adresu nepovažuje', () => {
    service.reverseGeocode.mockReturnValue(of({ ...address('Brno'), street: null, city: null }));
    form.onMapPointSelected({ lat: 49, lon: 15 });
    expect(form['locationMessage']()).toBeNull();
  });
});

describe('StoreForm – předvyplnění z účtenky', () => {
  const prefill = {
    name: 'ALBERT',
    street: 'Nádražní 1',
    postalCode: '100 00',
    city: 'Vzorov',
    ico: '12345678',
    country: null,
  };
  let service: {
    chains: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
    geocode: ReturnType<typeof vi.fn>;
    reverseGeocode: ReturnType<typeof vi.fn>;
  };
  const found = {
    lat: 48.1,
    lon: 17.1,
    displayName: 'Nádražní 1',
    osmRef: 'way/5',
    country: 'SK',
  };
  const geocoded = (...candidates: (typeof found)[]) =>
    of({ status: OsmLookupStatus.Ok, candidates, areas: [], attribution: 'OSM' });
  let form: StoreForm;

  beforeEach(() => {
    service = {
      chains: vi.fn(() => of([])),
      search: vi.fn(() => of({ items: [] })),
      geocode: vi.fn(() => geocoded()),
      reverseGeocode: vi.fn(() => of({ status: OsmLookupStatus.Unavailable, attribution: 'OSM' })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: StoreService, useValue: service },
        { provide: CountryService, useValue: { country: signal('CZ'), countries: signal([]) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      ],
    });
    form = TestBed.runInInjectionContext(() => new StoreForm());
  });

  it('vyplní pole a řetězec převezme z číselníku i se zápisem názvu', () => {
    service.chains.mockReturnValue(of([{ id: '7', name: 'Albert', country: 'CZ', aliases: [] }]));
    form['applyPrefill'](prefill);
    expect(form['prefilled']()).toBe(true);
    expect(form['street']()).toBe('Nádražní 1');
    expect(form['postalCode']()).toBe('100 00');
    expect(form['city']()).toBe('Vzorov');
    expect(form['ico']()).toBe('12345678');
    expect(service.chains).toHaveBeenCalledWith('ALBERT', 'CZ');
    expect(form['chainId']()).toBe('7');
    expect(form['name']()).toBe('Albert');
  });

  it('po změně země zahodí opožděný řetězec staré země a najde ho v nové', () => {
    const slow = new Subject<unknown>();
    const lidl = (id: string, country: string) => [{ id, name: 'Lidl', country, aliases: [] }];
    service.chains.mockReturnValueOnce(slow).mockReturnValue(of(lidl('de', 'DE')));
    form['applyPrefill']({ ...prefill, name: 'Lidl' });
    form.onCountryChange('DE');
    slow.next(lidl('cz', 'CZ'));
    expect(service.chains).toHaveBeenLastCalledWith('Lidl', 'DE');
    expect(form['chainId']()).toBe('de');

    service.chains.mockReturnValue(of([]));
    form.onCountryChange('SK');
    expect(form['chainId']()).toBeNull();
    expect(form['displayChainOptions']()).toEqual([]);
  });

  it('bez shody s číselníkem nechá název, jak ho stroj přečetl', () => {
    service.chains.mockReturnValue(of([{ id: '8', name: 'Albert Hypermarket', aliases: [] }]));
    form['applyPrefill'](prefill);
    expect(form['chainId']()).toBeNull();
    expect(form['name']()).toBe('ALBERT');
  });

  it('podruhé už rozepsaný formulář nepřepíše', () => {
    form['applyPrefill'](prefill);
    form['city'].set('Jinde');
    form['applyPrefill'](prefill);
    expect(form['city']()).toBe('Jinde');
  });

  it('souřadnice dohledá samo, převezme zemi nálezu a mapu neotevře', () => {
    const show = vi.fn();
    Object.assign(form, { locationMap: () => ({ show }) });
    service.geocode.mockReturnValue(geocoded(found));
    form['applyPrefill'](prefill);
    expect(service.geocode).toHaveBeenCalledExactlyOnceWith(
      'Nádražní 1',
      'Vzorov',
      '100 00',
      'CZ',
      true,
    );
    expect(form['currentLat']()).toBe(48.1);
    expect(form['foundFromAddress']()).toBe(true);
    expect(form['country']()).toBe('SK');
    expect(form['countryFromAddress']()).toBe(true);
    expect(show).not.toHaveBeenCalled();
    form.geocode();
    expect(show).toHaveBeenCalledOnce();
  });

  it('se zahozeným bodem vrátí i zemi, kterou z něj převzalo', () => {
    service.geocode.mockReturnValue(geocoded({ ...found, country: 'SI' }));
    Object.assign(form, { countryOptions: signal(['CZ', 'SK', 'SI']) });
    form['applyPrefill'](prefill);
    expect(form['country']()).toBe('SI');
    form.onAddressChange();
    expect(form['currentLat']()).toBeNull();
    expect(form['country']()).toBe('CZ');
    expect(form['countryFromAddress']()).toBe(false);
  });

  it('mapu po automatickém nálezu otevře jen se svolením z Nastavení', () => {
    const autoOpenMap = TestBed.inject(AutoOpenMapService);
    service.geocode.mockReturnValue(geocoded(found));
    form['applyPrefill'](prefill);
    expect(form['mapRequested']()).toBe(false);

    autoOpenMap.setEnabled(true);
    form = TestBed.runInInjectionContext(() => new StoreForm());
    form['applyPrefill'](prefill);
    expect(form['mapRequested']()).toBe(true);
    autoOpenMap.setEnabled(false);
  });

  it('samo dohledaný bod nedoplňuje adresu z OSM', () => {
    service.geocode.mockReturnValue(geocoded(found));
    form['applyPrefill']({ ...prefill, postalCode: null });
    expect(form['currentLat']()).toBe(48.1);
    expect(service.reverseGeocode).not.toHaveBeenCalled();
    expect(form['postalCode']()).toBe('');
  });

  it('oprava adresy zahodí i nevybranou nabídku, vybraný bod nechá', () => {
    vi.useFakeTimers();
    try {
      const other = { ...found, osmRef: 'way/6' };
      service.geocode.mockReturnValue(geocoded(found, other));
      form['applyPrefill'](prefill);
      expect(form['geocodeCandidates']()).toHaveLength(2);
      form['street'].set('');
      form.onAddressChange();
      expect(form['geocodeCandidates']()).toEqual([]);
      vi.advanceTimersByTime(800);
      expect(service.geocode).toHaveBeenCalledOnce();

      form['street'].set('Nádražní 1');
      form.onAddressChange();
      vi.advanceTimersByTime(800);
      form.selectCandidate(other);
      form.onAddressChange();
      expect(form['selectedCandidateRef']()).toEqual(other);
      expect(form['geocodeCandidates']()).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('dům, který OSM nezná', () => {
    const smolnik = {
      lat: 48.73,
      lon: 20.74,
      displayName: 'Smolník, okres Gelnica',
      osmRef: 'relation/3',
      country: 'SK',
    };
    const unknownHouse = (...areas: (typeof smolnik)[]) =>
      of({ status: OsmLookupStatus.Ok, candidates: [], areas, attribution: 'OSM' });
    const nearest = {
      status: OsmLookupStatus.Ok,
      street: 'Iná 5',
      city: 'Smolník',
      postalCode: '055 66',
      country: 'SK',
      osmRef: 'way/9',
      attribution: 'OSM',
    };
    const receipt = {
      ...prefill,
      street: 'Smolník 210',
      city: 'Smolník',
      postalCode: '05566',
    };
    let show: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      show = vi.fn();
      Object.assign(form, { locationMap: () => ({ show }) });
      service.reverseGeocode.mockReturnValue(of(nearest));
    });

    it('mapu připraví na obci, ale bod ani zemi z ní nepřevezme', () => {
      service.geocode.mockReturnValue(unknownHouse(smolnik));
      form['applyPrefill'](receipt);
      expect(form['mapFocus']()).toEqual(smolnik);
      expect(form['currentLat']()).toBeNull();
      expect(form['country']()).toBe('CZ');
      expect(show).not.toHaveBeenCalled();
      form.geocode();
      expect(show).toHaveBeenCalledOnce();
      expect(form['locationMessage']()).toBeNull();
    });

    it('označený bod převezme zemi, adresu z účtenky nechá i po posunutí', () => {
      service.geocode.mockReturnValue(unknownHouse(smolnik));
      form['applyPrefill'](receipt);
      form.onMapPointSelected({ lat: 48.731, lon: 20.741 });
      form.onMapPointSelected({ lat: 48.732, lon: 20.742 });
      expect(form['street']()).toBe('Smolník 210');
      expect(form['postalCode']()).toBe('05566');
      expect(form['country']()).toBe('SK');
      expect(form['currentLat']()).toBe(48.732);
      expect(form['geocodeAreas']()).toEqual([]);
      expect(form['mapFocus']()).toBeNull();
    });

    it('adresu chrání i během opakovaného hledání a po jeho výpadku', () => {
      service.geocode.mockReturnValueOnce(unknownHouse(smolnik));
      form['applyPrefill'](receipt);
      service.geocode.mockReturnValueOnce(new Subject());
      form.geocode();
      form.onMapPointSelected({ lat: 48.731, lon: 20.741 });
      expect(form['street']()).toBe('Smolník 210');

      service.geocode.mockReturnValueOnce(
        of({
          status: OsmLookupStatus.Unavailable,
          candidates: [],
          areas: [],
          attribution: 'OSM',
        }),
      );
      form.geocode();
      form.onMapPointSelected({ lat: 48.732, lon: 20.742 });
      expect(form['street']()).toBe('Smolník 210');
    });

    it('adresu nechá i tehdy, když se nenajde ani obec', () => {
      service.geocode.mockReturnValue(unknownHouse());
      form['applyPrefill'](receipt);
      form.onMapPointSelected({ lat: 48.731, lon: 20.741 });
      expect(form['street']()).toBe('Smolník 210');
      expect(form['postalCode']()).toBe('05566');
    });

    it('z víc obcí se vybírá a výběr jen přesune mapu', () => {
      const other = { ...smolnik, osmRef: 'node/2', country: 'CZ' };
      service.geocode.mockReturnValue(unknownHouse(smolnik, other));
      form['applyPrefill'](receipt);
      expect(form['mapFocus']()).toBeNull();
      form.focusArea(other);
      expect(form['mapFocus']()).toEqual(other);
      expect(form['currentLat']()).toBeNull();
    });

    it('oprava adresy obec zahodí a klik do mapy zase bere adresu bodu', () => {
      service.geocode.mockReturnValue(unknownHouse(smolnik));
      form['applyPrefill'](receipt);
      form.onAddressChange();
      expect(form['geocodeAreas']()).toEqual([]);
      expect(form['mapFocus']()).toBeNull();
      form.onMapPointSelected({ lat: 48.731, lon: 20.741 });
      expect(form['street']()).toBe('Iná 5');
    });

    it('vložené souřadnice nastaví bod a adresu nepřepíšou', () => {
      form['applyPrefill'](receipt);
      form['coordinates'].set('nesmysl');
      form.applyCoordinates();
      expect(form['coordinatesInvalid']()).toBe(true);
      expect(form['currentLat']()).toBeNull();
      form['coordinates'].set('48.7293, 20.7390');
      form.applyCoordinates();
      expect(form['coordinatesInvalid']()).toBe(false);
      expect(form['currentLat']()).toBe(48.7293);
      expect(form['selectedCandidateRef']()).toBeNull();
      expect(form['street']()).toBe('Smolník 210');
    });
  });

  describe('GPS a odložené hledání', () => {
    let onFix: (position: { coords: { latitude: number; longitude: number } }) => void;
    let onDenied: () => void;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal('navigator', {
        geolocation: {
          getCurrentPosition: (ok: typeof onFix, denied: typeof onDenied) => {
            onFix = ok;
            onDenied = denied;
          },
        },
      });
      form['applyPrefill'](prefill);
      form['street'].set('Nádražní 7');
      form.onAddressChange();
      form.useMyLocation();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('pomalou GPS hledání nepřebije, ani po další opravě adresy', () => {
      form.onAddressChange();
      vi.advanceTimersByTime(800);
      expect(service.geocode).toHaveBeenCalledOnce();
      onFix({ coords: { latitude: 50, longitude: 14 } });
      expect(form['currentLat']()).toBe(50);
    });

    it('po odmítnutí GPS se hledání dokončí', () => {
      onDenied();
      expect(service.geocode).toHaveBeenCalledTimes(2);
      expect(form['locating']()).toBe(false);
    });
  });

  it('zemi z účtenky nález ani zpětné hledání nepřepíše', () => {
    service.geocode.mockReturnValue(geocoded({ ...found, country: 'CZ' }));
    service.reverseGeocode.mockReturnValue(
      of({ status: OsmLookupStatus.Ok, country: 'CZ', city: 'Vzorov', attribution: 'OSM' }),
    );
    form['applyPrefill']({ ...prefill, country: 'SK' });
    expect(service.geocode.mock.lastCall?.slice(3)).toEqual(['SK', false]);
    expect(form['country']()).toBe('SK');
    expect(form['countryFromAddress']()).toBe(false);
  });

  it('bez ulice samo nehledá', () => {
    form['applyPrefill']({ ...prefill, street: null });
    expect(service.geocode).not.toHaveBeenCalled();
  });

  it('samo nenalezenou adresu nehlásí, výpadek a ruční hledání ano', () => {
    form['applyPrefill'](prefill);
    expect(form['locationMessage']()).toBeNull();
    form.geocode();
    expect(form['locationMessage']()).toBe('store.location.notFound');
    service.geocode.mockReturnValue(
      of({ status: OsmLookupStatus.Unavailable, candidates: [], areas: [], attribution: 'OSM' }),
    );
    form.geocode(true);
    expect(form['locationMessage']()).toBe('store.location.unavailable');
  });

  it('oprava adresy zahodí samo dohledaný bod a hledá znovu, bod z mapy nechá', () => {
    vi.useFakeTimers();
    try {
      service.geocode.mockReturnValueOnce(geocoded(found));
      form['applyPrefill'](prefill);
      form['street'].set('Nádražní 7');
      form.onAddressChange();
      expect(form['currentLat']()).toBeNull();
      vi.advanceTimersByTime(800);
      expect(service.geocode).toHaveBeenCalledTimes(2);
      form.onMapPointSelected({ lat: 50, lon: 14 });
      form.onAddressChange();
      vi.advanceTimersByTime(800);
      expect(service.geocode).toHaveBeenCalledTimes(2);
      expect(form['currentLat']()).toBe(50);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('StoreForm – převzetí provozovny z OpenStreetMap', () => {
  const candidate = {
    name: 'Albert',
    street: 'Nádražní 12',
    city: 'Vzorov',
    postalCode: '100 00',
    country: 'SK',
    lat: 50.1,
    lon: 14.4,
    osmRef: 'node/42',
    brand: 'Albert',
  };
  const receipt = {
    name: 'AHOLD Czech Republic',
    street: 'Masarykova 1',
    postalCode: '100 01',
    city: 'Vzorov',
    ico: '44012373',
    country: null,
  };
  let service: {
    chains: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    geocode: ReturnType<typeof vi.fn>;
    reverseGeocode: ReturnType<typeof vi.fn>;
  };
  let form: StoreForm;

  beforeEach(() => {
    service = {
      chains: vi.fn(() => of([{ id: '7', name: 'Albert', country: 'SK', aliases: [] }])),
      search: vi.fn(() => of({ items: [] })),
      create: vi.fn(() => of({ id: '9' })),
      geocode: vi.fn(() =>
        of({ status: OsmLookupStatus.Ok, candidates: [], areas: [], attribution: 'OSM' }),
      ),
      reverseGeocode: vi.fn(() => of({ status: OsmLookupStatus.Unavailable, attribution: 'OSM' })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: StoreService, useValue: service },
        { provide: CountryService, useValue: { country: signal('CZ'), countries: signal([]) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      ],
    });
    form = TestBed.runInInjectionContext(() => new StoreForm());
  });

  it('název a adresu vezme z OSM, IČO z účtenky a řetězec podle značky', () => {
    form['applyOsmCandidate'](candidate, '© OSM', receipt);
    expect(form['name']()).toBe('Albert');
    expect(form['street']()).toBe('Nádražní 12');
    expect(form['postalCode']()).toBe('100 00');
    expect(form['country']()).toBe('SK');
    expect(form['ico']()).toBe('44012373');
    expect(form['icoFromReceipt']()).toBe(true);
    expect(form['prefilled']()).toBe(false);
    expect(form['osmAttributionText']()).toBe('© OSM');
    expect(service.chains).toHaveBeenCalledWith('Albert', 'SK');
    expect(form['chainId']()).toBe('7');
    expect(form['pointFromOsm']()).toBe(true);
  });

  it('uloží obchod jako OSM_DERIVED s bodem a odkazem z OSM', () => {
    form['applyOsmCandidate'](candidate, '© OSM', null);
    form.submit();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Albert',
        city: 'Vzorov',
        country: 'SK',
        ico: null,
        lat: 50.1,
        lon: 14.4,
        geoSource: GeoSource.Osm,
        osmRef: 'node/42',
        dataOrigin: DataOrigin.OsmDerived,
      }),
    );
  });

  it('posunutý bod uloží jako COMMUNITY, původ textu zůstává OSM_DERIVED', () => {
    form['applyOsmCandidate'](candidate, '© OSM', null);
    form.onMapPointSelected({ lat: 50.2, lon: 14.5 });
    expect(form['pointFromOsm']()).toBe(false);
    form.submit();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 50.2,
        lon: 14.5,
        geoSource: GeoSource.Community,
        osmRef: 'node/42',
        dataOrigin: DataOrigin.OsmDerived,
      }),
    );
  });

  it('po převzetí z OSM se formulář na údaje z účtenky už nepřepne', () => {
    form['applyOsmCandidate'](candidate, '© OSM', receipt);
    form['applyPrefill'](receipt);
    expect(form['name']()).toBe('Albert');
    expect(form['street']()).toBe('Nádražní 12');
    expect(form['prefilled']()).toBe(false);
    expect(service.geocode).not.toHaveBeenCalled();
  });

  it('bez OSM obchod z účtenky zůstává vlastní (dataOrigin se neposílá)', () => {
    service.chains.mockReturnValue(of([]));
    form['applyPrefill'](receipt);
    form.submit();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ geoSource: null, osmRef: null, dataOrigin: null }),
    );
  });
});
