import { Component, computed, input } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { NoticeBadge as NoticeBadgeValue } from '../models/catalog';
import { NoticeBadge } from './notice-badge';

/** Užší tvar, než jaký vrací codegen (`ProductSummaryFieldsFragment`) — jen pole, která
 *  komponenta/pomocná funkce skutečně potřebují, ať se dá použít i pro `Product` (detail). */
export interface ProductThumbSource {
  photos?: readonly { thumbnailUrl: string }[] | null;
  externalImage?: { thumbnailUrl: string; attribution: string } | null;
}

/**
 * Stejné pravidlo jako {@link usesExternalImageFallback} — jestli produkt vlastní fotku nemá,
 * ale komunitní zápis o něm existuje, ukáže se aspoň externí zdroj (Open Food Facts). Atribuci
 * zdroje do řádku seznamu nevejde, proto ji volající strana shrne pod celý seznam jednou
 * (`usesExternalImageFallback` napříč `results()`), stejně jako na detailu zboží
 * (product-detail-page.html), jen s hromadnou poznámkou místo textu u každého řádku.
 */
export function usesExternalImageFallback(source: ProductThumbSource): boolean {
  return !(source.photos && source.photos.length > 0) && !!source.externalImage;
}

/**
 * Miniatura zboží pro řádek výsledků (hledání, zápis ceny) — priorita zdroje: vlastní fotka >
 * obrázek z Open Food Facts > zástupná ikona. Mobilní protějšek: ui/common/ProductThumb.kt.
 *
 * `noticeBadge` přidá do rohu ikonku upozornění ke zboží (`notice-badge.ts`). Volající ji
 * předává výslovně, ne z produktu: na řádku účtenky platí jen upozornění k TOMUHLE nákupu
 * (`ReceiptLine.notices`), ne `Product.noticeBadge`.
 */
@Component({
  selector: 'app-product-thumb',
  imports: [NzIconModule, NoticeBadge],
  template: `
    @if (thumbnailUrl(); as url) {
      <img [src]="url" [alt]="name()" [title]="externalAttribution() ?? name()" class="thumb" />
    } @else {
      <span class="thumb thumb-placeholder" aria-hidden="true">
        <span nz-icon nzType="picture"></span>
      </span>
    }
    @if (noticeBadge(); as badge) {
      <app-notice-badge class="thumb-notice" [badge]="badge" />
    }
  `,
  styles: `
    /* Kotva pro ikonku upozornění v rohu; v řádku se miniatura nesmí smrštit. */
    :host {
      position: relative;
      display: inline-flex;
      flex-shrink: 0;
    }
    .thumb {
      width: 36px;
      height: 36px;
      border-radius: var(--kc-space-1);
      object-fit: cover;
      flex-shrink: 0;
    }
    .thumb-placeholder {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.04);
      color: rgba(0, 0, 0, 0.25);
      font-size: var(--kc-font-lg);
    }
    /* Přesah přes pravý dolní roh — ikonka nezakryje obal, ale je u fotky, ne vedle textu. */
    .thumb-notice {
      position: absolute;
      right: calc(-1 * var(--kc-space-1));
      bottom: calc(-1 * var(--kc-space-1));
    }
  `,
})
export class ProductThumb {
  readonly name = input<string>('');
  readonly photos = input<ProductThumbSource['photos']>(null);
  readonly externalImage = input<ProductThumbSource['externalImage']>(null);
  readonly noticeBadge = input<NoticeBadgeValue | null | undefined>(null);

  protected readonly thumbnailUrl = computed<string | null>(() => {
    const photos = this.photos();
    if (photos && photos.length > 0) return photos[0].thumbnailUrl;
    return this.externalImage()?.thumbnailUrl ?? null;
  });

  protected readonly externalAttribution = computed<string | null>(() => {
    const photos = this.photos();
    if (photos && photos.length > 0) return null;
    return this.externalImage()?.attribution ?? null;
  });
}

/** Užší tvar než {@link ProductThumbSource} — velký náhled bere plnou fotku, ne miniaturu
 *  (na plné šířce by byl thumbnail rozmazaný), takže potřebuje `url`. */
export interface ProductPreviewSource {
  photos?: readonly { url: string }[] | null;
  externalImage?: { url: string; attribution: string } | null;
}

/**
 * Velký náhled zboží nad názvem (zápis ceny) — stejná priorita zdroje jako {@link ProductThumb}
 * (vlastní fotka > Open Food Facts), ale plná fotka a `object-fit: contain`, ať se neořezávají
 * obaly s různým poměrem stran. Bez obrázku nevykreslí NIC (na rozdíl od miniatury v řádku
 * seznamu, kde zástupná ikona drží zarovnání). Mobilní protějšek: ui/common/ProductThumb.kt.
 */
@Component({
  selector: 'app-product-preview',
  template: `
    @if (imageUrl(); as url) {
      <img [src]="url" [alt]="name()" class="preview" />
    }
  `,
  styles: `
    .preview {
      display: block;
      width: 100%;
      max-height: 200px;
      object-fit: contain;
      border-radius: var(--kc-space-1);
      background: rgba(0, 0, 0, 0.04);
    }
  `,
})
export class ProductPreview {
  readonly name = input<string>('');
  readonly photos = input<ProductPreviewSource['photos']>(null);
  readonly externalImage = input<ProductPreviewSource['externalImage']>(null);

  protected readonly imageUrl = computed<string | null>(() => {
    const photos = this.photos();
    if (photos && photos.length > 0) return photos[0].url;
    return this.externalImage()?.url ?? null;
  });
}
