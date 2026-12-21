import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import type { LeafletItem, LeafletPageImage } from '../../models/catalog';
import { LeafletItemStatus } from '../../models/generated/enums';
import { FormatService } from '../../services/format-service';
import { LeafletPageImages } from './leaflet-page-images';
import { bboxPercentRect, scrollTargetForBbox } from './leaflet-rules';

/** Stupně zvětšení — 1 = stránka na šířku panelu. */
const ZOOM_LEVELS = [1, 1.5, 2, 3, 4];

/**
 * Prohlížeč stránek letáku v levé části detailu (docs/letaky.md, „Moderace"): listování,
 * zvětšení a nad obrázkem obdélníky položek té stránky. `bbox` je relativní (0–1)
 * k vyrenderované stránce, kterou dostal model (`.claude/rules/letaky.md`), takže se kreslí
 * v procentech nad stejným obrázkem. Vybraná položka je zvýrazněná a stránka se na ni posune;
 * klik na obdélník položku vybere.
 */
@Component({
  selector: 'app-leaflet-page-viewer',
  imports: [
    FormsModule,
    TranslocoDirective,
    NzButtonModule,
    NzIconModule,
    NzSelectModule,
    NzSpinModule,
  ],
  templateUrl: './leaflet-page-viewer.html',
  styleUrl: './leaflet-page-viewer.css',
})
export class LeafletPageViewer {
  private readonly images = inject(LeafletPageImages);
  protected readonly format = inject(FormatService);

  readonly pages = input.required<readonly LeafletPageImage[]>();
  readonly items = input.required<readonly LeafletItem[]>();
  readonly selectedId = input<string | null>(null);
  readonly pageNo = model(1);
  readonly itemSelect = output<string>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly canvas = viewChild<ElementRef<HTMLElement>>('canvas');

  protected readonly zoomIndex = signal(0);
  protected readonly zoom = computed(() => ZOOM_LEVELS[this.zoomIndex()]);
  protected readonly maxZoomIndex = ZOOM_LEVELS.length - 1;
  protected readonly approved = LeafletItemStatus.Approved;
  protected readonly skipped = LeafletItemStatus.Skipped;

  protected readonly pageIndex = computed(() =>
    this.pages().findIndex((page) => page.pageNo === this.pageNo()),
  );
  protected readonly page = computed(() => this.pages()[this.pageIndex()] ?? null);
  protected readonly slot = computed(() => this.images.slot(this.page()));

  /** Obdélníky položek aktuální stránky — vybraná až nakonec, ať je nahoře. */
  protected readonly boxes = computed(() => {
    const pageNo = this.pageNo();
    const selected = this.selectedId();
    return this.items()
      .filter((item) => item.pageNo === pageNo && item.bbox)
      .map((item) => ({ item, rect: bboxPercentRect(item.bbox!), selected: item.id === selected }))
      .sort((a, b) => Number(a.selected) - Number(b.selected));
  });

  constructor() {
    effect(() => {
      const page = this.page();
      untracked(() => {
        this.images.ensure(page);
        // Další stránku dopředu — listování pak nečeká na síť.
        this.images.ensure(this.pages()[this.pageIndex() + 1]);
      });
    });
    // Po výběru položky, změně zvětšení nebo načtení obrázku posunout stránku na výřez.
    effect(() => {
      const id = this.selectedId();
      this.zoom();
      const ready = this.slot()?.state === 'ready';
      if (!id || !ready) return;
      untracked(() => requestAnimationFrame(() => this.scrollToItem(id)));
    });
  }

  protected go(delta: number): void {
    const next = this.pages()[this.pageIndex() + delta];
    if (next) this.pageNo.set(next.pageNo);
  }

  protected zoomBy(delta: number): void {
    this.zoomIndex.update((index) => Math.min(this.maxZoomIndex, Math.max(0, index + delta)));
  }

  protected retry(): void {
    this.images.retry(this.page());
  }

  private scrollToItem(id: string): void {
    const item = this.items().find((candidate) => candidate.id === id);
    const scroller = this.scroller()?.nativeElement;
    const canvas = this.canvas()?.nativeElement;
    if (!item?.bbox || item.pageNo !== this.pageNo() || !scroller || !canvas) return;
    const target = scrollTargetForBbox(
      item.bbox,
      { width: canvas.offsetWidth, height: canvas.offsetHeight },
      { width: scroller.clientWidth, height: scroller.clientHeight },
    );
    scroller.scrollTo({ ...target, behavior: 'smooth' });
  }
}
