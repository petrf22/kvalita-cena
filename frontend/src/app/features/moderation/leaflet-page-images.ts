import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import type { LeafletPageImage } from '../../models/catalog';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { LeafletService } from '../../services/leaflet-service';

export interface LeafletPageSlot {
  state: 'loading' | 'ready' | 'error' | 'offline';
  url: string | null;
}

/**
 * Obrázky stránek jednoho letáku pro prohlížeč i náhled výřezu u položky — každá stránka se
 * stáhne jednou (s tokenem, endpoint je jen pro moderátora a `no-store`) a drží jako object
 * URL, dokud žije detail letáku. Poskytuje se v `providers` stránky detailu, ne v rootu:
 * s odchodem ze stránky se object URL uvolní.
 */
@Injectable()
export class LeafletPageImages {
  private readonly leafletService = inject(LeafletService);
  private readonly slotsSignal = signal<Record<string, LeafletPageSlot>>({});
  private readonly requests = new Map<string, Subscription>();

  readonly slots = this.slotsSignal.asReadonly();

  constructor() {
    inject(ConnectivityService)
      .reconnected$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        for (const [url, slot] of Object.entries(this.slotsSignal())) {
          if (slot.state !== 'ready' && slot.state !== 'loading') this.load(url);
        }
      });
    inject(DestroyRef).onDestroy(() => this.releaseAll());
  }

  /** Stav obrázku stránky; null = stránka obrázek nemá (soubory smazala retence). */
  slot(page: LeafletPageImage | null | undefined): LeafletPageSlot | null {
    if (!page?.url) return null;
    return this.slotsSignal()[page.url] ?? { state: 'loading', url: null };
  }

  /** Spustí stažení stránky, pokud ještě neběží ani není hotové. */
  ensure(page: LeafletPageImage | null | undefined): void {
    if (!page?.url) return;
    const current = this.slotsSignal()[page.url];
    if (current && current.state !== 'error' && current.state !== 'offline') return;
    this.load(page.url);
  }

  /**
   * Uvolní obrázky stránek, které detail letáku už nemá — po novém rozpoznání má stránka novou
   * URL (`?v=` z id stránky na serveru) a stará by jinak zůstala v paměti do odchodu ze stránky.
   */
  retainOnly(urls: ReadonlySet<string>): void {
    const stale = Object.keys(this.slotsSignal()).filter((url) => !urls.has(url));
    if (stale.length === 0) return;
    for (const url of stale) {
      this.requests.get(url)?.unsubscribe();
      this.requests.delete(url);
    }
    this.slotsSignal.update((slots) => {
      const kept: Record<string, LeafletPageSlot> = {};
      for (const [url, slot] of Object.entries(slots)) {
        if (urls.has(url)) kept[url] = slot;
        else if (slot.url) URL.revokeObjectURL(slot.url);
      }
      return kept;
    });
  }

  retry(page: LeafletPageImage | null | undefined): void {
    if (page?.url) this.load(page.url);
  }

  private load(url: string): void {
    this.requests.get(url)?.unsubscribe();
    this.update(url, { state: 'loading', url: null });
    const request = this.leafletService.pageImage(url).subscribe({
      next: (blob) => this.update(url, { state: 'ready', url: URL.createObjectURL(blob) }),
      error: (err: unknown) =>
        this.update(url, { state: isNetworkError(err) ? 'offline' : 'error', url: null }),
    });
    this.requests.set(url, request);
  }

  private update(key: string, slot: LeafletPageSlot): void {
    this.slotsSignal.update((slots) => {
      const previous = slots[key];
      if (previous?.url && previous.url !== slot.url) URL.revokeObjectURL(previous.url);
      return { ...slots, [key]: slot };
    });
  }

  private releaseAll(): void {
    this.requests.forEach((request) => request.unsubscribe());
    this.requests.clear();
    for (const slot of Object.values(this.slotsSignal())) {
      if (slot.url) URL.revokeObjectURL(slot.url);
    }
  }
}
