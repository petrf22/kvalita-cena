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
  });
});
