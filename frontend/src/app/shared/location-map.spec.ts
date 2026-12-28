import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type * as LeafletNs from 'leaflet';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../icons-provider';
import { LocationMap, resolveLeaflet } from './location-map';

describe('resolveLeaflet', () => {
  const leaflet = { map: () => undefined } as unknown as typeof LeafletNs;

  it('rozbalí modul, který má jen default (produkční build)', () => {
    expect(resolveLeaflet({ default: leaflet })).toBe(leaflet);
  });

  it('modul s pojmenovanými exporty nechá být', () => {
    expect(resolveLeaflet(leaflet)).toBe(leaflet);
  });
});

describe('LocationMap', () => {
  it('po show() vykreslí mapu se značkou na zadaném bodě', async () => {
    TestBed.configureTestingModule({
      imports: [
        LocationMap,
        TranslocoTestingModule.forRoot({
          langs: { cs: {} },
          translocoConfig: { availableLangs: ['cs'], defaultLang: 'cs' },
        }),
      ],
      providers: [provideNzIcons(icons)],
    });
    const fixture = TestBed.createComponent(LocationMap);
    fixture.componentRef.setInput('lat', 50.43);
    fixture.componentRef.setInput('lon', 15.36);
    fixture.detectChanges();

    await fixture.componentInstance.show();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.leaflet-container')).not.toBeNull();
    expect(element.querySelector('.location-map-marker')).not.toBeNull();

    // Bod se zahodil a zbyla jen obec: mapa zůstává, značka ne.
    fixture.componentRef.setInput('lat', null);
    fixture.componentRef.setInput('lon', null);
    fixture.componentRef.setInput('focus', { lat: 50.44, lon: 15.35 });
    await fixture.whenStable();
    expect(element.querySelector('.leaflet-container')).not.toBeNull();
    expect(element.querySelector('.location-map-marker')).toBeNull();

    fixture.componentRef.setInput('lat', 50.45);
    fixture.componentRef.setInput('lon', 15.37);
    await fixture.whenStable();
    expect(element.querySelectorAll('.location-map-marker')).toHaveLength(1);
  });

  describe('zvětšená mapa', () => {
    function create() {
      TestBed.configureTestingModule({
        imports: [
          LocationMap,
          TranslocoTestingModule.forRoot({
            langs: { cs: {} },
            translocoConfig: { availableLangs: ['cs'], defaultLang: 'cs' },
          }),
        ],
        providers: [provideNzIcons(icons)],
      });
      const component = TestBed.createComponent(LocationMap).componentInstance;
      const emitted: unknown[] = [];
      component.pointChange.subscribe((point) => emitted.push(point));
      return { component, emitted };
    }

    it('bod předá až potvrzením', () => {
      const { component, emitted } = create();
      component['openExpanded']();
      component['draft'].set({ lat: 48.7, lon: 20.7 });
      expect(emitted).toEqual([]);
      component['confirmExpanded']();
      expect(emitted).toEqual([{ lat: 48.7, lon: 20.7 }]);
      expect(component['expandedOpen']()).toBe(false);
    });

    it('zrušení nic nezmění a příště začne znovu od původního bodu', () => {
      const { component, emitted } = create();
      component['openExpanded']();
      component['draft'].set({ lat: 48.7, lon: 20.7 });
      component['expandedOpen'].set(false);
      component['openExpanded']();
      expect(component['draft']()).toBeNull();
      expect(emitted).toEqual([]);
    });
  });
});
