import {
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import type * as LeafletNs from 'leaflet';
import { MapPoint } from './parse-coordinates';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_MAX_ZOOM, MAP_TILE_URL } from './map-tiles';

const DEFAULT_CENTER: [number, number] = [49.8, 15.5]; // střed ČR — bez zadaného bodu
const DEFAULT_ZOOM = 7;
const POINT_ZOOM = 16;
const AREA_ZOOM = 14; // obec: vidět jsou ulice i okolí středu

/**
 * Leaflet je CommonJS a tvar modulu z `import()` závisí na bundleru: v produkčním buildu má jen
 * `default`, jinde jsou `map`, `marker`… přímo na modulu. Typy tenhle rozdíl neznají — bez
 * rozbalení by mapa v produkci spadla na `map is not a function` a zůstalo by prázdné místo.
 */
export function resolveLeaflet(
  module: typeof LeafletNs | { default: typeof LeafletNs },
): typeof LeafletNs {
  return 'default' in module ? module.default : module;
}

/**
 * Mapa nad OpenStreetMap (Leaflet) — dva režimy: náhled (souřadnice se jen zobrazí) a výběr
 * bodu (klik do mapy nebo přetažení značky mění souřadnice). `import type` níž je jen typ pro
 * TypeScript, žádný kód se nebalí — skutečný modul se natáhne až uvnitř {@link show}, tedy
 * teprve po kliknutí na "Zobrazit mapu".
 *
 * Mapové dlaždice (tile.openstreetmap.org) se na rozdíl od geocodeAddress/reverseGeocode
 * stahují PŘÍMO Z PROHLÍŽEČE — vědomá výjimka z pravidla "jen ze serveru" (docs/soukromi.md):
 * appka to zmírňuje tím, že se dlaždice nenačtou automaticky, jen na výslovné přání
 * uživatele. Mobilní protějšek: mobile ui/common/LocationMap.kt (osmdroid).
 */
@Component({
  selector: 'app-location-map',
  imports: [NgTemplateOutlet, NzButtonModule, NzIconModule, NzModalModule, TranslocoPipe],
  templateUrl: './location-map.html',
  styleUrl: './location-map.css',
})
export class LocationMap {
  readonly lat = input<number | null>(null);
  readonly lon = input<number | null>(null);
  readonly editable = input(false);
  /**
   * Místo, které má mapa ukázat (obec) — jen střed, žádná značka ani výběr. Má přednost i před
   * bodem: kdo ho nastavil, hledá nové místo. Volající ho po výběru bodu zruší.
   */
  readonly focus = input<MapPoint | null>(null);
  /** Otevřít bez kliknutí — volající smí jen se svolením z Nastavení (AutoOpenMapService). */
  readonly openRequested = input(false);
  /** Mapa uvnitř zvětšeného okna: načte se hned, vyplní výšku a sama už zvětšit nejde. */
  readonly expanded = input(false);
  @Output() readonly pointChange = new EventEmitter<MapPoint>();

  protected readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('mapContainer');
  protected readonly loaded = signal(false);
  protected readonly loading = signal(false);
  protected readonly canExpand = computed(() => this.editable() && !this.expanded());
  protected readonly expandedOpen = signal(false);
  /** Bod rozpracovaný ve zvětšené mapě — ven jde až potvrzením. */
  protected readonly draft = signal<MapPoint | null>(null);

  private map: LeafletNs.Map | null = null;
  private marker: LeafletNs.Marker | null = null;
  private leaflet: typeof LeafletNs | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    // Mapu inicializuje, jakmile se v šabloně objeví kontejner (po show()) — signálová query
    // se sama přepočítá při změně DOM, není potřeba ručně čekat na vykreslení.
    effect(() => {
      const container = this.mapContainer();
      if (container && this.leaflet && !this.map) {
        this.initMap(container.nativeElement);
      }
    });

    // Souřadnice se po zobrazení mapy dál mohou měnit zvenčí (reverseGeocode, "Použít mou
    // polohu") — přesuň značku, samotnou mapu tím neinicializujeme znovu.
    effect(() => {
      const lat = this.lat();
      const lon = this.lon();
      if (this.map && this.leaflet && lat != null && lon != null) {
        this.setMarker(lat, lon, false);
      } else if (lat == null || lon == null) {
        // Zahozený bod nesmí na mapě zůstat — vypadal by jako poloha, která se uloží.
        this.marker?.remove();
        this.marker = null;
      }
    });

    effect(() => {
      const focus = this.focus();
      if (focus) this.map?.setView([focus.lat, focus.lon], AREA_ZOOM);
    });

    effect(() => {
      if (this.expanded() || this.openRequested()) void this.show();
    });

    inject(DestroyRef).onDestroy(() => {
      this.resizeObserver?.disconnect();
      this.map?.remove();
    });
  }

  protected openExpanded(): void {
    const lat = this.lat();
    const lon = this.lon();
    this.draft.set(lat != null && lon != null ? { lat, lon } : null);
    this.expandedOpen.set(true);
  }

  protected confirmExpanded(): void {
    const point = this.draft();
    this.expandedOpen.set(false);
    if (!point || (point.lat === this.lat() && point.lon === this.lon())) return;
    this.pointChange.emit(point);
    void this.show();
  }

  async show(): Promise<void> {
    if (this.loaded()) return;
    this.loading.set(true);
    try {
      this.leaflet = resolveLeaflet(await import('leaflet'));
      this.loaded.set(true);
    } finally {
      // I po neúspěšném stažení (offline) — jinak by tlačítko zůstalo napořád v načítání.
      this.loading.set(false);
    }
  }

  private initMap(container: HTMLDivElement): void {
    const leaflet = this.leaflet;
    if (!leaflet || this.map) return;

    const lat = this.lat();
    const lon = this.lon();
    const hasPoint = lat != null && lon != null;
    const focus = this.focus();

    this.map = leaflet.map(container);
    if (focus) this.map.setView([focus.lat, focus.lon], AREA_ZOOM);
    else if (hasPoint) this.map.setView([lat, lon], POINT_ZOOM);
    else this.map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    // Okno se zvětšenou mapou dostane konečný rozměr až po otevření — bez přepočtu by část
    // plochy zůstala bez dlaždic.
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
      this.resizeObserver.observe(container);
    }
    leaflet
      .tileLayer(MAP_TILE_URL, {
        attribution: MAP_TILE_ATTRIBUTION,
        maxZoom: MAP_TILE_MAX_ZOOM,
      })
      .addTo(this.map);

    if (hasPoint) {
      this.setMarker(lat, lon, true); // výřez už je nastavený výš
    }

    if (this.editable()) {
      this.map.on('click', (event: LeafletNs.LeafletMouseEvent) => {
        this.setMarker(event.latlng.lat, event.latlng.lng, true);
        this.pointChange.emit({ lat: event.latlng.lat, lon: event.latlng.lng });
      });
    }
  }

  private setMarker(lat: number, lon: number, keepView: boolean): void {
    const leaflet = this.leaflet;
    const map = this.map;
    if (!leaflet || !map) return;

    if (!this.marker) {
      const icon = leaflet.divIcon({ className: 'location-map-marker', iconSize: [18, 18] });
      this.marker = leaflet.marker([lat, lon], { icon, draggable: this.editable() }).addTo(map);
      if (this.editable()) {
        this.marker.on('dragend', () => {
          const position = this.marker!.getLatLng();
          this.pointChange.emit({ lat: position.lat, lon: position.lng });
        });
      }
    } else {
      this.marker.setLatLng([lat, lon]);
    }

    if (!keepView) {
      map.setView([lat, lon], Math.max(map.getZoom(), POINT_ZOOM));
    }
  }
}
