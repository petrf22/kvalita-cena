import { describe, expect, it } from 'vitest';
import type { LeafletDetail, LeafletItem, LeafletProduct } from '../../models/catalog';
import { ErrorCode } from '../../models/generated/enums';
import { GraphQlAppError } from '../../services/graphql-service';
import {
  LeafletItemDraft,
  bboxPercentRect,
  buildHeaderInput,
  buildLeafletItemInput,
  bulkApprovableIds,
  canRejectLeaflet,
  canRequeueLeaflet,
  confidenceLevel,
  cropView,
  draftFromItem,
  emptyItemDraft,
  failedItemSeq,
  headerDraftFromLeaflet,
  headerValidityReversed,
  isDraftDirty,
  isHeaderDirty,
  isLeafletEditable,
  isoDateCache,
  itemApproveProblems,
  itemCounts,
  itemSaveProblems,
  leafletApproveProblems,
  paddedBbox,
  productFitsLeafletChain,
  scrollTargetForBbox,
  uploadFileProblem,
} from './leaflet-rules';

const TODAY = '2026-12-20';

/** Jen pole, na která pravidla sahají — zbytek fragmentu testu nevadí. */
function product(id: string): LeafletProduct {
  return { id, name: `Zboží ${id}` } as LeafletProduct;
}

function item(values: Partial<LeafletItem> = {}): LeafletItem {
  return {
    id: '1',
    pageNo: 2,
    seq: 1,
    bbox: { x: 0.1, y: 0.2, w: 0.3, h: 0.1 },
    rawText: 'Máslo 250 g 39,90',
    name: 'Máslo',
    brand: null,
    netContentValue: 250,
    netContentUom: 'G',
    variableWeight: false,
    priceAmount: 39.9,
    regularPrice: 54.9,
    priceKind: 'PROMO',
    multibuyQty: null,
    multibuyTotal: null,
    validFrom: null,
    validTo: null,
    confidence: 0.9,
    candidates: [],
    product: product('42'),
    createProduct: false,
    category: null,
    status: 'PENDING',
    announcementId: null,
    quantityBasis: null,
    ...values,
  } as LeafletItem;
}

function draft(values: Partial<LeafletItemDraft> = {}): LeafletItemDraft {
  return { ...draftFromItem(item()), ...values };
}

function leaflet(values: Partial<LeafletDetail> = {}): LeafletDetail {
  return {
    id: '9',
    chain: { id: '7', name: 'Albert', chainType: 'CHAIN' },
    title: 'Týdenní akce',
    validFrom: '2026-12-18',
    validTo: '2026-12-24',
    status: 'RECOGNIZED',
    currency: 'CZK',
    pages: [],
    items: [item({ status: 'APPROVED' })],
    ...values,
  } as LeafletDetail;
}

describe('stavy letáku', () => {
  it('upravovat jde jen rozpoznaný leták', () => {
    expect(isLeafletEditable('RECOGNIZED')).toBe(true);
    expect(isLeafletEditable('APPROVED')).toBe(false);
    expect(isLeafletEditable('QUEUED')).toBe(false);
  });

  it('znovu rozpoznat jde selhaný a rozpoznaný, zamítnout i čekající ve frontě', () => {
    expect(canRequeueLeaflet('FAILED')).toBe(true);
    expect(canRequeueLeaflet('RECOGNIZED')).toBe(true);
    expect(canRequeueLeaflet('QUEUED')).toBe(false);
    expect(canRejectLeaflet('QUEUED')).toBe(true);
    expect(canRejectLeaflet('APPROVED')).toBe(false);
    expect(canRejectLeaflet('PROCESSING')).toBe(false);
  });
});

describe('koncept položky', () => {
  it('rozpojenou gramáž z modelu (číslo bez jednotky) nepřevezme', () => {
    const d = draftFromItem(item({ netContentValue: 250, netContentUom: null }));
    expect(d.netContentUom).toBeNull();
    expect(d.netContentValue).toBeNull();
  });

  it('jednotku PCS formulář nenabízí — gramáž zůstane prázdná', () => {
    const d = draftFromItem(item({ netContentValue: 6, netContentUom: 'PCS' }));
    expect(d.netContentUom).toBeNull();
    expect(d.netContentValue).toBeNull();
  });

  it('druh ceny, který leták neohlašuje, se změní na akci', () => {
    expect(draftFromItem(item({ priceKind: 'REGULAR' })).priceKind).toBe('PROMO');
  });

  it('vlastní platnost je zapnutá, když ji položka má', () => {
    expect(draftFromItem(item()).ownValidity).toBe(false);
    expect(draftFromItem(item({ validTo: '2026-12-22' })).ownValidity).toBe(true);
  });

  it('zvolené zboží má přednost před „Nové zboží"', () => {
    expect(draftFromItem(item({ createProduct: true })).createProduct).toBe(false);
    expect(draftFromItem(item({ product: null, createProduct: true })).createProduct).toBe(true);
  });

  it('nová položka je rozpracovaná vždy, uložená jen po změně', () => {
    expect(isDraftDirty(emptyItemDraft(), null)).toBe(true);
    expect(isDraftDirty(draftFromItem(item()), item())).toBe(false);
    expect(isDraftDirty(draft({ name: 'Máslo tradiční' }), item())).toBe(true);
    // Mezery kolem názvu se na server neposílají, takže to není změna.
    expect(isDraftDirty(draft({ name: ' Máslo ' }), item())).toBe(false);
  });
});

describe('sestavení LeafletItemInput', () => {
  const placement = { pageNo: 2, bbox: { x: 0.1, y: 0.2, w: 0.3, h: 0.1 } };

  it('posílá všechna pole včetně umístění', () => {
    expect(buildLeafletItemInput(draftFromItem(item()), placement)).toEqual({
      name: 'Máslo',
      brand: null,
      variableWeight: false,
      quantityBasis: null,
      netContentValue: 250,
      netContentUom: 'G',
      priceAmount: 39.9,
      regularPrice: 54.9,
      priceKind: 'PROMO',
      multibuyQty: null,
      multibuyTotal: null,
      validFrom: null,
      validTo: null,
      productId: '42',
      createProduct: false,
      categoryId: null,
      pageNo: 2,
      bbox: { x: 0.1, y: 0.2, w: 0.3, h: 0.1 },
    });
  });

  it('gramáž jde jen jako celá dvojice', () => {
    const input = buildLeafletItemInput(
      draft({ netContentUom: 'KG', netContentValue: null }),
      placement,
    );
    expect(input.netContentUom).toBeNull();
    expect(input.netContentValue).toBeNull();
  });

  it('váhové zboží gramáž neposílá, jen základ ceny', () => {
    const input = buildLeafletItemInput(draft({ variableWeight: true }), placement);
    expect(input.variableWeight).toBe(true);
    expect(input.netContentValue).toBeNull();
    expect(input.netContentUom).toBeNull();
    expect(input.quantityBasis).toBe('PER_KG');
    const perLitre = buildLeafletItemInput(
      draft({ variableWeight: true, quantityBasis: 'PER_L' }),
      placement,
    );
    expect(perLitre.quantityBasis).toBe('PER_L');
    expect(buildLeafletItemInput(draft({ quantityBasis: 'PER_L' }), placement).quantityBasis).toBe(
      null,
    );
  });

  it('základ ceny převezme z uložené váhové položky', () => {
    expect(
      draftFromItem(item({ variableWeight: true, quantityBasis: 'PER_L' })).quantityBasis,
    ).toBe('PER_L');
    expect(draftFromItem(item({ variableWeight: true })).quantityBasis).toBe('PER_KG');
  });

  it('počet kusů a cena za všechny jen u množstevní slevy', () => {
    const multibuy = buildLeafletItemInput(
      draft({ priceKind: 'MULTIBUY', multibuyQty: 3, multibuyTotal: 99 }),
      placement,
    );
    expect(multibuy.multibuyQty).toBe(3);
    expect(multibuy.multibuyTotal).toBe(99);
    // Cena za kus zůstává, ať se po přepnutí druhu zpátky neztratí.
    expect(multibuy.priceAmount).toBe(39.9);
    const promo = buildLeafletItemInput(draft({ multibuyQty: 3, multibuyTotal: 99 }), placement);
    expect(promo.multibuyQty).toBeNull();
    expect(promo.multibuyTotal).toBeNull();
  });

  it('platnost položky jen při zapnutém přepínači', () => {
    const off = buildLeafletItemInput(draft({ validFrom: '2026-12-19' }), placement);
    expect(off.validFrom).toBeNull();
    const on = buildLeafletItemInput(
      draft({ ownValidity: true, validFrom: '2026-12-19', validTo: '2026-12-21' }),
      placement,
    );
    expect([on.validFrom, on.validTo]).toEqual(['2026-12-19', '2026-12-21']);
  });

  it('kategorie jen u nového zboží, nové zboží jen bez zvoleného', () => {
    const chosen = buildLeafletItemInput(
      draft({ createProduct: true, categoryId: '5' }),
      placement,
    );
    expect(chosen.productId).toBe('42');
    expect(chosen.createProduct).toBe(false);
    expect(chosen.categoryId).toBeNull();
    const fresh = buildLeafletItemInput(
      draft({ product: null, createProduct: true, categoryId: '5' }),
      placement,
    );
    expect(fresh.productId).toBeNull();
    expect(fresh.createProduct).toBe(true);
    expect(fresh.categoryId).toBe('5');
  });

  it('prázdné texty jdou jako null', () => {
    const input = buildLeafletItemInput(draft({ name: '  ', brand: '' }), placement);
    expect(input.name).toBeNull();
    expect(input.brand).toBeNull();
  });
});

describe('problémy položky', () => {
  it('úplná položka nemá žádný', () => {
    expect(itemApproveProblems(draftFromItem(item()))).toEqual([]);
  });

  it('jednotka bez hodnoty brání uložení', () => {
    expect(itemSaveProblems(draft({ netContentUom: 'G', netContentValue: null }))).toEqual([
      'netContent',
    ]);
    expect(itemSaveProblems(draft({ netContentUom: 'G', netContentValue: 0 }))).toEqual([
      'netContent',
    ]);
    // U váhového zboží se gramáž neposílá, takže nevadí.
    expect(
      itemSaveProblems(draft({ variableWeight: true, netContentUom: 'G', netContentValue: null })),
    ).toEqual([]);
  });

  it('množstevní sleva potřebuje 2–99 kusů a cenu za všechny', () => {
    expect(itemSaveProblems(draft({ priceKind: 'MULTIBUY' }))).toEqual(['multibuy']);
    expect(
      itemSaveProblems(draft({ priceKind: 'MULTIBUY', multibuyQty: 1, multibuyTotal: 20 })),
    ).toEqual(['multibuy']);
    expect(
      itemSaveProblems(draft({ priceKind: 'MULTIBUY', multibuyQty: 3, multibuyTotal: 20 })),
    ).toEqual([]);
  });

  it('množstevní sleva nepotřebuje cenu za kus', () => {
    expect(
      itemApproveProblems(
        draft({ priceKind: 'MULTIBUY', multibuyQty: 2, multibuyTotal: 50, priceAmount: null }),
      ),
    ).toEqual([]);
  });

  it('záporná cena a obrácená platnost brání uložení', () => {
    expect(itemSaveProblems(draft({ regularPrice: -1 }))).toEqual(['amount']);
    expect(
      itemSaveProblems(
        draft({ ownValidity: true, validFrom: '2026-12-22', validTo: '2026-12-21' }),
      ),
    ).toEqual(['validity']);
  });

  it('schválení potřebuje cenu, zboží a u nového zboží název', () => {
    expect(itemApproveProblems(draft({ priceAmount: null }))).toEqual(['price']);
    expect(itemApproveProblems(draft({ product: null }))).toEqual(['product']);
    expect(itemApproveProblems(draft({ product: null, createProduct: true, name: ' ' }))).toEqual([
      'name',
    ]);
  });
});

describe('hromadné schválení', () => {
  it('bere jen nerozhodnuté s jistotou nad prahem a se zvoleným zbožím nebo novým zbožím', () => {
    const items = [
      item({ id: 'a', confidence: 0.9 }),
      item({ id: 'b', confidence: 0.84 }),
      item({ id: 'c', confidence: 0.95, product: null, createProduct: false }),
      item({ id: 'd', confidence: 0.95, product: null, createProduct: true }),
      item({ id: 'e', confidence: 0.99, status: 'SKIPPED' }),
      item({ id: 'f', confidence: null }),
      item({ id: 'g', confidence: 0.85 }),
    ];
    expect(bulkApprovableIds(items, 0.85)).toEqual(['a', 'd', 'g']);
  });

  it('vynechá položky, které by schválení letáku odmítlo, a neuložené', () => {
    const items = [
      item({ id: 'a', priceAmount: null }),
      item({ id: 'b', product: null, createProduct: true, name: null }),
      item({ id: 'c' }),
      item({ id: 'd' }),
    ];
    expect(bulkApprovableIds(items, 0.5, new Set(['d']))).toEqual(['c']);
  });
});

describe('počty a jistota', () => {
  it('spočítá položky podle stavu', () => {
    expect(
      itemCounts([
        item({ status: 'PENDING' }),
        item({ status: 'APPROVED' }),
        item({ status: 'SKIPPED' }),
        item(),
      ]),
    ).toEqual({ total: 4, pending: 2, approved: 1, skipped: 1 });
  });

  it('úroveň jistoty podle prahu hromadného schválení', () => {
    expect(confidenceLevel(0.85, 0.85)).toBe('high');
    expect(confidenceLevel(0.6, 0.85)).toBe('medium');
    expect(confidenceLevel(0.49, 0.85)).toBe('low');
  });
});

describe('hlavička a schválení letáku', () => {
  it('hlavička se změnou je rozpracovaná, mezery v titulku ne', () => {
    const l = leaflet();
    const d = headerDraftFromLeaflet(l);
    expect(isHeaderDirty(d, l)).toBe(false);
    expect(isHeaderDirty({ ...d, title: ' Týdenní akce ' }, l)).toBe(false);
    expect(isHeaderDirty({ ...d, chain: null }, l)).toBe(true);
    expect(buildHeaderInput({ ...d, title: '' })).toEqual({
      chainId: '7',
      title: null,
      validFrom: '2026-12-18',
      validTo: '2026-12-24',
    });
  });

  it('pozná obrácenou platnost', () => {
    const d = headerDraftFromLeaflet(leaflet());
    expect(headerValidityReversed(d)).toBe(false);
    expect(headerValidityReversed({ ...d, validFrom: '2026-12-25' })).toBe(true);
  });

  it('úplný leták jde schválit', () => {
    expect(leafletApproveProblems(leaflet(), TODAY, false, 0)).toEqual([]);
  });

  it('chybí řetězec, platnost, nerozhodnuté položky a neuložené změny', () => {
    const l = leaflet({
      chain: null,
      validTo: null,
      items: [item({ status: 'PENDING' }), item({ id: '2', status: 'PENDING' })],
    });
    expect(leafletApproveProblems(l, TODAY, true, 3)).toEqual([
      { key: 'chain' },
      { key: 'validity' },
      { key: 'pending', count: 2 },
      { key: 'headerUnsaved' },
      { key: 'itemsUnsaved', count: 3 },
    ]);
  });

  it('prošlý leták schválit nejde, dnešní konec platnosti ještě ano', () => {
    expect(leafletApproveProblems(leaflet({ validTo: '2026-12-19' }), TODAY, false, 0)).toEqual([
      { key: 'expired' },
    ]);
    expect(leafletApproveProblems(leaflet({ validTo: TODAY }), TODAY, false, 0)).toEqual([]);
  });

  it('z chyby schválení vytáhne číslo položky', () => {
    expect(failedItemSeq(new GraphQlAppError(ErrorCode.LeafletItemIncomplete, ['12'], 'x'))).toBe(
      12,
    );
    expect(
      failedItemSeq(new GraphQlAppError(ErrorCode.LeafletAnnouncementDuplicate, [3], 'x')),
    ).toBe(3);
    expect(failedItemSeq(new GraphQlAppError(ErrorCode.LeafletItemsPending, [4], 'x'))).toBeNull();
    expect(failedItemSeq(new Error('x'))).toBeNull();
  });
});

describe('výřez nad stránkou', () => {
  it('převede bbox na procenta a ořízne ho do obrázku', () => {
    expect(bboxPercentRect({ x: 0.1, y: 0.25, w: 0.5, h: 0.2 })).toEqual({
      left: 10,
      top: 25,
      width: 50,
      height: 20,
    });
    const clipped = bboxPercentRect({ x: 0.8, y: -0.1, w: 0.5, h: 2 });
    expect(clipped.left).toBe(80);
    expect(clipped.top).toBe(0);
    expect(clipped.width).toBeCloseTo(20);
    expect(clipped.height).toBe(100);
  });

  it('okraj kolem výřezu nepřeteče přes stránku', () => {
    const padded = paddedBbox({ x: 0.01, y: 0.5, w: 0.2, h: 0.49 }, 0.02);
    expect(padded.x).toBe(0);
    expect(padded.y).toBeCloseTo(0.48);
    expect(padded.w).toBeCloseTo(0.23);
    expect(padded.h).toBeCloseTo(0.52);
  });

  it('náhled výřezu: zvětšení, posun a poměr stran v pixelech stránky', () => {
    const view = cropView({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, { width: 1000, height: 2000 }, 200);
    expect(view).toEqual({
      backgroundSize: '200% 400%',
      backgroundPosition: '50% 66.667%',
      aspectRatio: '1',
      maxWidth: '200px',
    });
  });

  it('výřez přes celou šířku nemá posun do strany', () => {
    const view = cropView({ x: 0, y: 0, w: 1, h: 0.5 }, { width: 800, height: 1000 }, 100);
    expect(view?.backgroundPosition).toBe('0% 0%');
    expect(view?.aspectRatio).toBe('1.6');
  });

  it('prázdný výřez nebo stránka bez rozměrů náhled nemá', () => {
    expect(cropView({ x: 0.2, y: 0.2, w: 0, h: 0.1 }, { width: 100, height: 100 }, 100)).toBeNull();
    expect(cropView({ x: 0.2, y: 0.2, w: 0.1, h: 0.1 }, { width: 0, height: 100 }, 100)).toBeNull();
  });

  it('posune zvětšenou stránku tak, aby byl výřez uprostřed, ale ne za okraj', () => {
    const content = { width: 2000, height: 3000 };
    const viewport = { width: 500, height: 600 };
    expect(scrollTargetForBbox({ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, content, viewport)).toEqual({
      left: 850,
      top: 1350,
    });
    expect(scrollTargetForBbox({ x: 0, y: 0, w: 0.05, h: 0.05 }, content, viewport)).toEqual({
      left: 0,
      top: 0,
    });
    expect(scrollTargetForBbox({ x: 0.95, y: 0.95, w: 0.05, h: 0.05 }, content, viewport)).toEqual({
      left: 1500,
      top: 2400,
    });
  });
});

describe('kontrola souboru před nahráním', () => {
  it('přijme PDF a obrázky do limitu', () => {
    expect(
      uploadFileProblem({ name: 'letak.pdf', size: 1024, type: 'application/pdf' }, 30),
    ).toBeNull();
    expect(
      uploadFileProblem({ name: 'strana.webp', size: 1024, type: 'image/webp' }, 30),
    ).toBeNull();
  });

  it('typ pozná i podle přípony, když prohlížeč MIME nezná', () => {
    expect(uploadFileProblem({ name: 'LETAK.PDF', size: 10, type: '' }, 30)).toBeNull();
    expect(
      uploadFileProblem({ name: 'letak.pdf', size: 10, type: 'application/x-pdf' }, 30),
    ).toBeNull();
    expect(uploadFileProblem({ name: 'letak.docx', size: 10, type: '' }, 30)).toBe('type');
    expect(uploadFileProblem({ name: 'foto.heic', size: 10, type: 'image/heic' }, 30)).toBe('type');
  });

  it('odmítne soubor nad limit', () => {
    expect(
      uploadFileProblem({ name: 'a.pdf', size: 30 * 1024 * 1024 + 1, type: 'application/pdf' }, 30),
    ).toBe('size');
    expect(
      uploadFileProblem({ name: 'a.pdf', size: 30 * 1024 * 1024, type: 'application/pdf' }, 30),
    ).toBeNull();
  });
});

describe('datum pro nz-date-picker', () => {
  it('pro stejný den vrací stejnou referenci, jinak by se NgModel zacyklil', () => {
    const toDate = isoDateCache();
    const first = toDate('2026-12-20');
    expect(first).toBe(toDate('2026-12-20'));
    expect(first?.getDate()).toBe(20);
    expect(toDate('2026-12-21')).not.toBe(first);
    expect(toDate(null)).toBeNull();
  });
});

describe('zboží pro akci řetězce', () => {
  const scoped = (catalogScope: string, chainId?: string) =>
    ({
      id: '1',
      name: 'Zboží',
      catalogScope,
      scopeChain: chainId ? { id: chainId, name: 'Řetězec' } : null,
    }) as unknown as LeafletProduct;

  it('globální ano, řetězec jen týž, provozovna nikdy', () => {
    expect(productFitsLeafletChain(scoped('GLOBAL'), '7')).toBe(true);
    expect(productFitsLeafletChain(scoped('LEGACY_GLOBAL'), '7')).toBe(true);
    expect(productFitsLeafletChain(scoped('CHAIN', '7'), '7')).toBe(true);
    expect(productFitsLeafletChain(scoped('CHAIN', '8'), '7')).toBe(false);
    expect(productFitsLeafletChain(scoped('STORE'), '7')).toBe(false);
    expect(productFitsLeafletChain(scoped('CHAIN', '8'), null)).toBe(true);
  });
});
