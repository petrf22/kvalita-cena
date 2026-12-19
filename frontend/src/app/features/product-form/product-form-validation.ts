import type { PhotoKind } from '../../models/generated/enums';
import { NetContentUom, Product, UnitBase, UpdateProductInput } from '../../models/catalog';
import { normalizeCode } from '../../shared/gtin';

/** Název v jednom jazyce, jak ho vrací API (`Product.names`, `ExternalProductCandidate.names`). */
export interface NameInLanguage {
  lang?: string | null;
  name: string;
}

export interface ProductNameSubmit {
  lang: string;
  name: string;
}

/**
 * Názvy po jazycích na mapu jazyk→název. Položky bez jazyka se zahazují — u „hlavního" názvu
 * z OFF se jazyk poznat nedá (docs/lokalizace.md) a formulář by ho neměl kam zařadit.
 */
export function namesByLang(
  names: readonly NameInLanguage[] | null | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of names ?? []) {
    if (entry.lang) result[entry.lang] = entry.name;
  }
  return result;
}

/**
 * Které z ostatních jazyků poslat serveru: jen ty, jejichž text se liší od zdrojové hodnoty.
 * U OFF kandidáta je to podmínka, ne optimalizace — poslat zpátky nezměněný název z OFF by
 * znamenalo zapsat cizí data do `core.product_name`, což ODbL share-alike zakazuje
 * (CLAUDE.md, past OFF kandidáta).
 */
export function changedNames(
  current: Record<string, string>,
  source: Record<string, string>,
  excludeLang: string,
): ProductNameSubmit[] {
  return Object.entries(current)
    .filter(
      ([lang, name]) => lang !== excludeLang && name.trim() !== '' && name.trim() !== source[lang],
    )
    .map(([lang, name]) => ({ lang, name: name.trim() }));
}

/**
 * Čistá validace/dopočty pro formulář nového zboží — mimo Angular, ať jde otestovat Vitestem
 * bez TestBed (stejný vzor jako price-chart-geometry.ts). Server (ProductCatalogService)
 * je jediný zdroj pravdy pro netContentBase — appka jen ukazuje uživateli náhled, aby věděl,
 * co se uloží, ne aby počítala něco jiného.
 */

export function isProductFormValid(hasEnoughName: boolean, categoryId: string | null): boolean {
  return hasEnoughName && !!categoryId;
}

/** Primární název k odeslání: `name === null` = nechat název z Open Food Facts. */
export interface PrimaryName {
  name: string | null;
  nameLang: string;
}

/**
 * Pořadí cizích jazyků pro upozornění, tlačítko „Převzít" i volbu primárního názvu: jazyk
 * zvolené země první (appka česky + nákup na Slovensku = slovenský obal v ruce), pak ostatní
 * v pořadí nabídky. Zrcadlo mobilního `foreignLangOrder`.
 */
export function foreignLangOrder(
  allLangs: readonly string[],
  appLang: string,
  countryLang: string | null,
): string[] {
  return [...new Set([...(countryLang ? [countryLang] : []), ...allLangs])].filter(
    (l) => l !== appLang,
  );
}

/** První vyplněný název v jiném jazyce než jazyk appky — zdroj tlačítka „Převzít název". */
export function firstForeignName(
  otherNames: Record<string, string>,
  langOrder: readonly string[],
): { lang: string; name: string } | null {
  for (const lang of langOrder) {
    const name = otherNames[lang]?.trim();
    if (name) return { lang, name };
  }
  return null;
}

/**
 * Jaký primární název založení zboží pošle. Název v jazyce appky je nepovinný, pokud má zboží
 * název v jakémkoli jiném jazyce (docs/lokalizace.md, „Název zboží po jazycích"):
 * vyplněný název v jazyce appky má přednost; jinak, zná-li zboží OFF pod jakýmkoli názvem,
 * `name = null` (server nechá název z OFF, jazyk appky zůstane dírou pro komunitu); jinak se
 * primárním stane první jiný jazyk, který uživatel SÁM vyplnil nebo změnil oproti `source`
 * (nezměněný název z OFF by přes createProduct skončil v core.product — ODbL) — volající ho
 * vyřadí z `names`
 * (`changedNames(…, nameLang)`), duplicita s `nameLang` je na serveru chyba; nic → `null`.
 * Cizí text se tím NEpřesouvá do pole „Název" — odchází se svým skutečným jazykem.
 * Pole „Název" s nezměněným převzatým názvem z OFF (`isUnchangedCopy`) se bere jako prázdné:
 * „Převzít název" bez úpravy by jinak uložilo OFF hodnotu jako vlastní název, a ještě
 * s jazykem appky (slovenština jako čeština).
 * Zrcadlo mobilního `resolvePrimaryName`.
 */
export function resolvePrimaryName(
  appLang: string,
  name: string,
  otherNames: Record<string, string>,
  langOrder: readonly string[],
  offHasName: boolean,
  source: Record<string, string> = {},
): PrimaryName | null {
  const trimmed = name.trim();
  if (trimmed && !isUnchangedCopy(trimmed, source)) return { name: trimmed, nameLang: appLang };
  if (offHasName) return { name: null, nameLang: appLang };
  const ownNames = Object.fromEntries(
    Object.entries(otherNames).filter(([lang, value]) => value.trim() !== source[lang]),
  );
  const foreign = firstForeignName(ownNames, langOrder);
  return foreign ? { name: foreign.name, nameLang: foreign.lang } : null;
}

/**
 * Je text v poli „Název" beze změny převzatý cizí název z `source` (název z OFF přes „Převzít
 * název")? Takový není vlastní název uživatele (ODbL). Zrcadlo mobilního `isUnchangedCopy`.
 */
export function isUnchangedCopy(name: string, source: Record<string, string>): boolean {
  const trimmed = name.trim();
  return trimmed !== '' && Object.values(source).some((value) => value.trim() === trimmed);
}

/**
 * Co ukázat pod polem „Název" — odvozené ze STEJNÉ podmínky jako validace (`hasEnoughName`),
 * aby formulář nikdy netvrdil „nepovinné" a zároveň nešel uložit:
 * - `optional` / `required`: pole je prázdné a zboží má název v jiném jazyce (`lang`/`name`
 *   zároveň plní tlačítko „Převzít název"); `required` třeba u úpravy, kde zboží název v jazyce
 *   appky už mělo, nebo po smazání kódu OFF kandidáta,
 * - `copiedUnchanged`: v poli je nezměněný převzatý název z OFF a uložit ho nejde (cesta přes
 *   createProduct, `resolvePrimaryName`).
 * Zrcadlo mobilního `nameHint`.
 */
export type NameHint =
  { kind: 'optional' | 'required'; lang: string; name: string } | { kind: 'copiedUnchanged' };

export function nameHint(
  name: string,
  otherNames: Record<string, string>,
  langOrder: readonly string[],
  hasEnoughName: boolean,
  source: Record<string, string>,
): NameHint | null {
  if (name.trim() === '') {
    const foreign = firstForeignName(otherNames, langOrder);
    return foreign ? { kind: hasEnoughName ? 'optional' : 'required', ...foreign } : null;
  }
  return !hasEnoughName && isUnchangedCopy(name, source) ? { kind: 'copiedUnchanged' } : null;
}

/** Zná OFF kandidát zboží pod nějakým názvem (i „hlavním" bez jazyka)? Zrcadlí `offHasName`
 *  v OffProductCatalogService.create. */
export function offHasAnyName(
  candidate: { name?: string | null; names?: readonly NameInLanguage[] | null } | null,
): boolean {
  if (!candidate) return false;
  return !!candidate.name?.trim() || (candidate.names ?? []).some((n) => n.name.trim() !== '');
}

/** Jednotka, ve které uživatel zadává gramáž/objem — to, co je na obalu. */
export type NetContentUomChoice = 'G' | 'KG' | 'ML' | 'L' | 'PCS';

/**
 * Jednotky nabídnuté ve formuláři, v pořadí nabídky. `PCS` mezi nimi schválně NENÍ: kusová
 * gramáž se nikdy nezadávala (u COUNT se hodnota vždy zahodila, viz `visibleNetContent`) a
 * „balení bez gramáže" se vyjadřuje prázdnou volbou, ne jednotkou „ks“. Menší jednotky (g/ml)
 * jdou první — většina obalů nese „60 g“ nebo „330 ml“ a uživatel má opisovat, ne přepočítávat.
 */
export const NET_CONTENT_UOM_CHOICES: readonly NetContentUomChoice[] = ['G', 'KG', 'ML', 'L'];

/** Jednotka, kterou nabízí combobox gramáže (bez `PCS`) — pro předvyplnění z cizího zdroje. */
export function isNetContentUomChoice(
  value: string | null | undefined,
): value is Exclude<NetContentUomChoice, 'PCS'> {
  return NET_CONTENT_UOM_CHOICES.includes(value as NetContentUomChoice);
}

/**
 * Základní jednotka odvozená z toho, co uživatel vybral v comboboxu jednotky — jediné místo,
 * kde `unitBase` vzniká. Formulář se na něj od 2026-09 neptá vlastní otázkou („Kus / Hmotnost /
 * Objem“): na „je rohlík kus, nebo hmotnost?“ správná odpověď neexistuje a `COUNT` stejně
 * znamenalo přesně totéž co nevyplněná gramáž (`net_content_base = 1`, cena za balení).
 *
 * Mapa je inverzí `NetContentCalculator.validateUomMatchesUnitBase` na serveru — odvodit u `G`
 * cokoli jiného než `MASS` by skončilo chybou UOM_MISMATCH až při uložení.
 */
export function unitBaseForUom(uom: NetContentUomChoice | null): UnitBase {
  switch (uom) {
    case 'G':
    case 'KG':
      return 'MASS';
    case 'ML':
    case 'L':
      return 'VOLUME';
    default:
      return 'COUNT';
  }
}

/**
 * Přepočet na základní jednotku (kg/l/ks) — zrcadlo `NetContentCalculator` na serveru, který
 * je pro `net_content_base` jediný zdroj pravdy. Appka ho potřebuje jen na náhled jednotkové
 * ceny, nikdy neposlá přepočtenou hodnotu místo zadané.
 */
export function netContentBase(
  value: number | null,
  uom: NetContentUomChoice | null,
): number | null {
  if (value == null || uom == null) return null;
  switch (uom) {
    case 'G':
    case 'ML':
      return value / 1000;
    case 'KG':
    case 'L':
    case 'PCS':
      return value;
  }
}

export interface NetContentFormState {
  /** Volba v comboboxu jednotky; `null` = „—“, tedy gramáž nevyplněná (cena za balení). */
  netContentUom: NetContentUomChoice | null;
  netContentValue: number | null;
  isVariableWeight: boolean;
  /**
   * Základní jednotka už uloženého zboží, jen pro editaci váhového zboží — u něj formulář
   * jednotku vůbec neukazuje, takže bez tohohle by se objemové váhové zboží (rozlévané víno)
   * při každé úpravě tiše překlopilo na hmotnost. U nového zboží `null`.
   */
  storedUnitBase?: UnitBase | null;
}

export interface VisibleNetContent {
  unitBase: UnitBase;
  netContentValue: number | null;
  netContentUom: NetContentUomChoice;
  isVariableWeight: boolean;
}

/**
 * Gramáž/objem, základní jednotka a příznak váhového zboží očištěné o to, co formulář právě
 * neukazuje — jediná cesta, kterou tahle čtveřice smí odejít do serveru, a jediné místo, kde
 * `unitBase` vzniká.
 *
 * Pole se totiž skrývají (u váhového zboží celý blok, bez vybrané jednotky číslo), ale signály
 * si hodnotu drží dál. Bez tohohle by do serveru dorazilo číslo, které uživatel zadal a pak
 * jednotku vrátil na „—“: 60 spárovaných s `PCS` uloží balení o 60 kusech, protože
 * `NetContentCalculator` u COUNT bere hodnotu rovnou jako počet — místo aby `net_content_base`
 * zůstalo 1.
 *
 * Pořadí větví je podstatné: váhové zboží se rozhoduje PRVNÍ, protože u něj server gramáž
 * ignoruje úplně (`NetContentCalculator` vrací 1 ještě před kontrolou jednotky) a za kg/l/kus
 * se cena označuje až při zápisu ceny (`QuantityBasis`).
 */
export function visibleNetContent(state: NetContentFormState): VisibleNetContent {
  if (state.isVariableWeight) {
    const unitBase: UnitBase = state.storedUnitBase === 'VOLUME' ? 'VOLUME' : 'MASS';
    return {
      unitBase,
      netContentValue: null,
      // Jednotka je u váhového zboží jen formalita (server ji nepoužije), ale dvojice
      // hodnota+jednotka musí odejít celá — proto základní jednotka, ne g/ml.
      netContentUom: unitBase === 'VOLUME' ? 'L' : 'KG',
      isVariableWeight: true,
    };
  }
  if (state.netContentUom == null) {
    return {
      unitBase: 'COUNT',
      netContentValue: null,
      netContentUom: 'PCS',
      isVariableWeight: false,
    };
  }
  return {
    unitBase: unitBaseForUom(state.netContentUom),
    netContentValue: state.netContentValue,
    netContentUom: state.netContentUom,
    isVariableWeight: false,
  };
}

/**
 * Náhled jednotkové ceny pro uživatele (server ji stejně dopočítá znovu z GENERATED sloupce) —
 * null, pokud gramáž není zadaná/kladná nebo se položka prodává jako váhové zboží (tam je
 * netContentBase vždy 1, cena na cedulce už je za kg/l). Gramáž chodí v jednotce z formuláře
 * (60 g), jednotková cena je ale vždy za kg/l — proto `netContentBase` uprostřed.
 */
export function previewUnitPrice(
  priceAmount: number | null,
  netContentValue: number | null,
  netContentUom: NetContentUomChoice | null,
  isVariableWeight: boolean,
): number | null {
  if (priceAmount == null || priceAmount <= 0) return null;
  if (isVariableWeight) return priceAmount;
  const base = netContentBase(netContentValue, netContentUom);
  if (base == null || base <= 0) return null;
  return priceAmount / base;
}

/** Minimální tvar OFF kandidáta, který formulář potřebuje — místo generovaného
 *  ProductLookupByCodeQuery typu, ať jde testovat i bez fixtur odpovídajících celému dotazu. */
export interface OffCandidateShape {
  name?: string | null;
  nameLang?: string | null;
  names?: readonly NameInLanguage[] | null;
  brandName?: string | null;
  category?: { id: string } | null;
  unitBase?: UnitBase | null;
  netContentValue?: number | null;
  netContentUom?: NetContentUom | null;
}

/**
 * Pole „Název" po příchodu (dalšího) OFF kandidáta. Název z OFF v jazyce appky přepíše
 * předvyplněnou zkratku z účtenky, ne ale to, co uživatel sám napsal. Nezměněný název
 * PŘEDCHOZÍHO kandidáta (`previousOffNames` — jeho název v jazyce appky i převzatý cizí) ale
 * vlastní není: sken A, smazání kódu, sken B bez názvu v jazyce appky by ho jinak nechal v poli
 * a uložil jako vlastní název zboží B (ODbL). Takový se nahradí názvem B, nebo vyprázdní.
 * Zrcadlo mobilního `nameAfterOffCandidate`.
 */
export function nameAfterOffCandidate(
  name: string,
  nameTouched: boolean,
  previousOffNames: readonly string[],
  offName: string | null,
): string {
  const trimmed = name.trim();
  const leftover = trimmed !== '' && previousOffNames.some((value) => value.trim() === trimmed);
  const userOwn = nameTouched && trimmed !== '' && !leftover;
  if (offName && !userOwn) return offName;
  return leftover ? '' : name;
}

export interface OffCandidateDefaults {
  name: string | null;
  /** Názvy z OFF po jazycích — zdroj pro sekci ostatních jazyků i pro diff při submitu. */
  names: Record<string, string>;
  brandName: string | null;
  categoryId: string | null;
  unitBase: UnitBase | null;
  netContentValue: number | null;
  /** Jednotka, ve které gramáž drží OFF — formulář ji přebírá, ať uživatel vidí „250 g" tak,
   *  jak je na obale, a ne přepočtené „0,25 kg". */
  netContentUom: NetContentUomChoice | null;
}

/**
 * Výchozí hodnoty formuláře z OFF kandidáta pro předvyplnění. Gramáž/objem se přebírá i s
 * jednotkou, jak ji OFF nese (typicky G/ML, `OffNetContentConverter` na backendu) — nic se
 * nepřepočítává. Tenhle snímek appka drží stranou (`offDefaults`) a při submitu ho používá
 * k rozhodnutí, které pole poslat serveru (CLAUDE.md, past OFF kandidáta).
 */
export function offCandidateDefaults(
  candidate: OffCandidateShape,
  lang: string,
): OffCandidateDefaults {
  const names = namesByLang(candidate.names);
  return {
    // Do pole "Název" patří jen název v jazyce appky. Když ho OFF nemá, zůstane pole PRÁZDNÉ
    // a cizojazyčná varianta se ukáže v sekci ostatních jazyků — předvyplnit ho německým
    // textem by znamenalo uložit němčinu jako český název (přesně to, co se opravuje).
    name: names[lang] ?? null,
    names,
    brandName: candidate.brandName ?? null,
    categoryId: candidate.category?.id ?? null,
    unitBase: candidate.unitBase ?? null,
    ...toFormNetContent(candidate.netContentValue, candidate.netContentUom),
  };
}

export interface FormNetContent {
  netContentValue: number | null;
  netContentUom: NetContentUomChoice | null;
}

/**
 * Gramáž/objem ze serveru do polí formuláře — beze změny čísla, jen s jednotkou vedle. Sdílí ji
 * prefill z OFF kandidáta i prefill z existujícího zboží (editace). Kusy do pole gramáže
 * nepatří (formulář ho u COUNT vůbec neukazuje), proto u PCS nechá obojí prázdné.
 */
export function toFormNetContent(
  value: number | null | undefined,
  uom: NetContentUom | null | undefined,
): FormNetContent {
  if (value == null || uom == null || uom === 'PCS') {
    return { netContentValue: null, netContentUom: null };
  }
  return { netContentValue: value, netContentUom: uom };
}

export interface OffTextFieldsSubmit {
  name: string | null;
  brandName: string | null;
  categoryId: string | null;
}

/**
 * Které textové/kategorie hodnoty poslat serveru vs. nechat je dál dodávat OFF (`null`) —
 * CatalogEditService.updateProduct je stejně porovná proti efektivní (OFF-doplněné) hodnotě,
 * tenhle filtr je jen pro jistotu/čitelnost, ne nutnost jako u gramáže níž.
 */
export function changedFromOff(
  current: { name: string; brandName: string; categoryId: string | null },
  defaults: OffCandidateDefaults,
): OffTextFieldsSubmit {
  return {
    name: sameOrNull(current.name.trim(), defaults.name),
    brandName: sameOrNull(current.brandName.trim() || null, defaults.brandName),
    categoryId: current.categoryId === defaults.categoryId ? null : current.categoryId,
  };
}

function sameOrNull(value: string | null, defaultValue: string | null): string | null {
  return value === defaultValue ? null : value;
}

export interface OffNetContentSubmit {
  netContentValue: number | null;
  netContentUom: NetContentUomChoice | null;
}

/**
 * Gramáž/objem pro CreateProductFromOffInput — hodnota a jednotka se MUSÍ posílat vždy jako
 * dvojice, nikdy jen jedna z nich (CLAUDE.md, past OFF kandidáta): server bez shody by spočítal
 * netContentBase ze staré OFF hodnoty (product.getNetContentValue()) spárované s novou jednotkou
 * z formuláře — 250 g vs. 0,25 kg by dalo číslo 1000× větší. Shoda s OFF defaultem v hodnotě
 * I jednotce (nebo nic nezadáno) → obojí `null`, ať hodnotu dál dodává OFF; jinak (uživatel
 * opravil číslo nebo přepnul jednotku, nebo OFF žádnou gramáž nedal) obojí z formuláře.
 */
export function netContentForOffSubmit(
  current: FormNetContent,
  defaults: FormNetContent,
): OffNetContentSubmit {
  if (current.netContentValue == null || current.netContentUom == null) {
    return { netContentValue: null, netContentUom: null };
  }
  const changed =
    defaults.netContentValue == null ||
    current.netContentUom !== defaults.netContentUom ||
    Math.abs(current.netContentValue - defaults.netContentValue) >= 1e-9;
  if (!changed) return { netContentValue: null, netContentUom: null };
  return { netContentValue: current.netContentValue, netContentUom: current.netContentUom };
}

/**
 * Naskenovaný/zadaný kód pořád patří k nabídnutému OFF kandidátovi — jinak uživatel kód smazal
 * nebo přepsal (bezkódová položka, jiné zboží) a appka musí uložit přes createProduct, ne
 * createProductFromOff (CLAUDE.md, past OFF kandidáta).
 */
export function codeMatchesOffCandidate(code: string, candidateCode: string): boolean {
  const normalized = normalizeCode(code);
  return normalized !== '' && normalized === normalizeCode(candidateCode);
}

export interface ProductFormDefaults {
  name: string;
  /** Všechny známé názvy po jazycích (i ty z OFF) — zdroj pro diff, viz `changedNames`. */
  names: Record<string, string>;
  brandName: string;
  categoryId: string | null;
  unitBase: UnitBase;
  netContentValue: number | null;
  netContentUom: NetContentUomChoice | null;
  piecesInPack: number | null;
  isVariableWeight: boolean;
}

/**
 * Prefill formuláře v režimu editace existujícího zboží — zrcadlo `offCandidateDefaults`, jen
 * zdroj je `Product` (z detailu), ne OFF kandidát. Gramáž/objem se přebírá i s uloženou
 * jednotkou (u zboží založeného před volbou jednotky to bude KG/L, u novějšího G/ML) — příště
 * ji uživatel vidí přesně tak, jak ji zadal.
 */
export function productFormDefaults(product: Product, lang: string): ProductFormDefaults {
  const names = namesByLang(product.names);
  return {
    // Stejné pravidlo jako u OFF kandidáta: pole "Název" je vždy v jazyce appky. Product.name
    // sem nejde dosadit naslepo — může to být fallback z jiného jazyka (viz Product.nameLang).
    name: names[lang] ?? '',
    names,
    brandName: product.brand?.name ?? '',
    categoryId: product.category?.id ?? null,
    unitBase: product.unitBase,
    ...toFormNetContent(product.netContentValue, product.netContentUom),
    piecesInPack: product.piecesInPack ?? null,
    isVariableWeight: product.isVariableWeight,
  };
}

export interface NetContentUpdateSubmit {
  netContentValue: number | null;
  netContentUom: NetContentUomChoice | null;
}

/**
 * Gramáž/objem pro UpdateProductInput — MUSÍ se posílat vždy jako dvojice, i když se změnil jen
 * `unitBase`/`isVariableWeight` (CatalogEditService.updateProduct přepočítává netContentBase
 * v jediném bloku podmíněném tím, že aspoň jedno z trojice netContentValue/netContentUom/
 * isVariableWeight přišlo nenulové — samotný unitBase by netContentBase pro novou jednotku
 * nedopočítal). Shoda s prefillem (nebo nic nezadáno) → obojí `null`, ať server nevytvoří
 * zbytečný patch; jinak (cokoli z trojice se změnilo) obojí z formuláře.
 */
export function netContentForUpdateSubmit(
  current: VisibleNetContent,
  defaults: ProductFormDefaults,
): NetContentUpdateSubmit {
  const changed =
    current.unitBase !== defaults.unitBase ||
    current.isVariableWeight !== defaults.isVariableWeight ||
    current.netContentUom !== (defaults.netContentUom ?? 'PCS') ||
    (current.netContentValue == null) !== (defaults.netContentValue == null) ||
    (current.netContentValue != null &&
      defaults.netContentValue != null &&
      Math.abs(current.netContentValue - defaults.netContentValue) >= 1e-9);
  if (!changed) return { netContentValue: null, netContentUom: null };
  return {
    netContentValue: current.netContentValue,
    // Jednotka musí dorazit i u váhového zboží (hodnota je tam null) — server podle ní ověřuje
    // shodu se základní jednotkou a bez ní by netContentBase nepřepočítal.
    netContentUom: current.netContentUom,
  };
}

export interface ProductFormState extends VisibleNetContent {
  name: string;
  /** Jazyk pole „Název" — vždy jazyk appky, server ho nikdy nehádá z textu. */
  nameLang: string;
  /** Názvy v OSTATNÍCH jazycích, už profiltrované přes `changedNames`. */
  names: ProductNameSubmit[];
  brandName: string;
  categoryId: string | null;
  piecesInPack: number | null;
}

/**
 * `UpdateProductInput` z aktuálního stavu formuláře proti prefillu — zrcadlo
 * `buildUpdateInput()` ve `shared/store-form.ts`. Pole beze změny se posílají jako `null`
 * (patch nad core.product_user_edit je jinak zbytečně široký), vyprázdnění pošle `clear*`.
 */
export function buildUpdateProductInput(
  form: ProductFormState,
  defaults: ProductFormDefaults,
): UpdateProductInput {
  const netContent = netContentForUpdateSubmit(form, defaults);
  const trimmedBrand = form.brandName.trim();
  return {
    name: form.name.trim() === defaults.name ? null : form.name.trim(),
    nameLang: form.nameLang,
    names: form.names.length > 0 ? form.names : null,
    brandName: trimmedBrand === '' || trimmedBrand === defaults.brandName ? null : trimmedBrand,
    clearBrand: trimmedBrand === '' && defaults.brandName !== '',
    categoryId: form.categoryId === defaults.categoryId ? null : form.categoryId,
    unitBase: form.unitBase === defaults.unitBase ? null : form.unitBase,
    netContentValue: netContent.netContentValue,
    netContentUom: netContent.netContentUom,
    // Vyprázdnění gramáže se `netContentValue: null` vyjádřit nedá (v patchi to znamená
    // "nezměněno") — server by sáhl po staré hodnotě a u kusového zboží ji spočítal jako počet.
    clearNetContent: form.netContentValue == null && defaults.netContentValue != null,
    piecesInPack: form.piecesInPack === defaults.piecesInPack ? null : form.piecesInPack,
    clearPiecesInPack: form.piecesInPack == null && defaults.piecesInPack != null,
    isVariableWeight:
      form.isVariableWeight === defaults.isVariableWeight ? null : form.isVariableWeight,
  };
}

export interface PendingPhotoUpload {
  file: File;
  kind: PhotoKind;
}

/**
 * Které vybrané fotky nahrát po založení zboží a v jakém pořadí — obě volitelné. Fotka zboží
 * jde první, ať dostane sortOrder 0 (hlavní fotka záznamu, MediaService.upload), etiketa až
 * po ní. Nahrání samotné zajišťuje volající komponenta až PO úspěšném createProduct/
 * createProductFromOff (docs/datovy-model.md, "fotky se nahrávají výhradně na existující
 * záznam") — tahle funkce jen určuje pořadí a druh, samotný upload nespouští.
 */
export function pendingPhotoUploads(
  itemFile: File | null,
  labelFile: File | null,
): PendingPhotoUpload[] {
  const uploads: PendingPhotoUpload[] = [];
  if (itemFile) uploads.push({ file: itemFile, kind: 'ITEM' });
  if (labelFile) uploads.push({ file: labelFile, kind: 'LABEL' });
  return uploads;
}
