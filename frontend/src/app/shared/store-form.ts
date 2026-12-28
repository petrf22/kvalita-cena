import {
  Component,
  EventEmitter,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  GeocodeCandidate,
  OsmStoreCandidate,
  RetailChain,
  Store,
  UpdateStoreInput,
} from '../models/catalog';
import { Subscription } from 'rxjs';
import { AutoOpenMapService } from '../services/auto-open-map-service';
import { CountryService } from '../services/country-service';
import { GeoSource, OsmLookupStatus } from '../models/generated/enums';
import { StoreService } from '../services/store-service';
import { translateError } from './error-message';
import { KNOWN_COUNTRIES } from './known-countries';
import { LocationMap } from './location-map';
import { MapPoint, parseCoordinates } from './parse-coordinates';
import { unambiguousChain } from './chain-match';
import { isOsmPoint, osmCandidateFormValues, storeGeoFields } from './osm-store-candidate';

const SIMILAR_CHECK_DEBOUNCE_MS = 400;
/** Stejná prodleva jako mobilní GEOCODE_DEBOUNCE_MS. */
const GEOCODE_DEBOUNCE_MS = 800;
const CHAIN_SEARCH_DEBOUNCE_MS = 300;

/**
 * Tvar identifikačního čísla firmy per zemi (docs/lokalizace.md) — zrcadlí
 * CompanyIdValidator/CompanyIdValidators na backendu (jen tvar, ne kontrolní součet —
 * ten appka nekontroluje, aby neduplikovala algoritmus). Země bez záznamu = appka
 * tvar nekontroluje vůbec, stejně jako backend hodnotu bez kontroly jen uloží.
 */
const COMPANY_ID_DIGITS: Record<string, number> = {
  CZ: 8,
  SK: 8,
  PL: 10,
  HR: 11,
  SI: 8,
  RS: 9,
  FR: 9,
  IT: 11,
};
/** AresService je zatím jediný napojený rejstřík (CompanyRegistry na backendu) — jen pro CZ. */
const COUNTRIES_WITH_REGISTRY: readonly string[] = ['CZ'];

/**
 * Údaje, kterými se předvyplní NOVÝ obchod — z hlavičky účtenky
 * (features/receipts/receipt-store-prefill.ts). Jsou to vlastní data uživatele, ne OSM, takže
 * obchod z nich vzniká s `dataOrigin` OWN. Předvyplnění z OpenStreetMap je vstup `osmCandidate`.
 */
export interface StorePrefill {
  name: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  ico: string | null;
  /** Země z DIČ na účtence — rozhoduje o měně všech budoucích cen obchodu. */
  country: string | null;
}

/**
 * Založení provozovny — pro zápis ceny bez sdílení polohy nebo zpětně z domova
 * (docs/datovy-model.md, "Identita provozovny"). Používá se uvnitř modalu ze StorePicker.
 *
 * Se vstupem `store` přejde do režimu editace existující provozovny (patch nad
 * core.store_user_edit, `updateStore`) — používá ji `features/store-detail`. Mobilní
 * protějšek: mobile ui/store/StoreFormScreen.kt.
 */
@Component({
  selector: 'app-store-form',
  imports: [
    FormsModule,
    NzFormModule,
    NzInputModule,
    NzButtonModule,
    NzIconModule,
    NzRadioModule,
    NzSelectModule,
    NzAlertModule,
    LocationMap,
    TranslocoDirective,
    TranslocoPipe,
  ],
  providers: [provideTranslocoScope('store')],
  templateUrl: './store-form.html',
  styleUrl: './store-form.css',
})
export class StoreForm {
  private readonly locationMap = viewChild(LocationMap);
  private readonly storeService = inject(StoreService);
  private readonly transloco = inject(TranslocoService);
  protected readonly countryService = inject(CountryService);
  private readonly autoOpenMap = inject(AutoOpenMapService);

  /** Nastavený vstup přepne formulář do režimu editace téhle provozovny. */
  readonly store = input<Store | null>(null);
  /** Předvyplnění nového obchodu (v režimu editace se ignoruje). */
  readonly prefill = input<StorePrefill | null>(null);
  /**
   * Provozovna vybraná v nabídce OpenStreetMap (StorePicker) — má přednost před `prefill`:
   * název a adresa jdou z OSM, z účtenky zůstává jen IČO. Obchod pak vznikne jako
   * `dataOrigin = OSM_DERIVED` (docs/datovy-model.md, pravidla 1 a 2).
   */
  readonly osmCandidate = input<OsmStoreCandidate | null>(null);
  /** Text atribuce ODbL k `osmCandidate` — chodí ze serveru a formulář ho musí ukázat. */
  readonly osmAttribution = input<string | null>(null);
  /** Formulář předvyplnila účtenka — stroj se mohl přečíst, uživatel má údaje zkontrolovat. */
  protected readonly prefilled = signal(false);
  /**
   * Převzatá provozovna z OSM — určuje `dataOrigin` i `osmRef` při uložení. Uživatel může cokoli
   * přepsat, značka původu zůstává: jde o to, ODKUD data pocházejí, ne jestli je pak někdo upravil.
   */
  protected readonly osmApplied = signal<OsmStoreCandidate | null>(null);
  protected readonly osmAttributionText = signal<string | null>(null);
  /** IČO (NIP…) převzaté z účtenky vedle údajů z OSM — hlavička formuláře to řekne. */
  protected readonly icoFromReceipt = signal(false);

  @Output() readonly created = new EventEmitter<Store>();
  @Output() readonly cancelled = new EventEmitter<void>();

  protected readonly name = signal('');
  /**
   * Číselník řetězců pro našeptávání (docs/stav-implementace.md). Výběr předvyplní `name`, ale
   * JEN pokud je pole názvu prázdné — rozepsaný název ("Kaufland Rokycany") se nikdy nepřepíše.
   */
  protected readonly chainId = signal<string | null>(null);
  protected readonly chainOptions = signal<RetailChain[]>([]);
  protected readonly selectedChain = signal<RetailChain | null>(null);
  protected readonly chainSearching = signal(false);
  protected readonly displayChainOptions = computed(() => {
    const list = [...this.chainOptions()];
    const selected = this.selectedChain();
    if (selected && !list.some((c) => c.id === selected.id)) list.unshift(selected);
    return list;
  });
  private chainSearchTimer?: ReturnType<typeof setTimeout>;
  private chainSubscription: Subscription | null = null;
  private prefillBrand: string | null = null;
  protected readonly street = signal('');
  protected readonly city = signal('');
  protected readonly postalCode = signal('');
  protected readonly ico = signal('');
  protected readonly url = signal('');

  /**
   * Určuje popisek/tvar IČO-NIP a viditelnost "Načíst z ARES" (docs/lokalizace.md) a je teď i
   * VOLITELNÝ vstup — dřív šla jen natvrdo 'CZ', přepsatelná jen skrz reverseGeocode
   * ("Použít mou polohu"), takže se slovenský/polský obchod založený z domova ukládal jako
   * český (a všem jeho cenám se navěky dosadilo CZK). Výchozí hodnota teď jde z
   * CountryService (viewerova volba v Nastavení), uživatel ji navíc může ručně přepsat ve
   * formuláři — viz country-select v šabloně. V režimu editace jde ze `store()`.
   *
   * Server country na rozdíl od zbytku formuláře gatuje TrustLevelService.isTrusted
   * (docs/lokalizace.md, "Country selector v UI") — má tvrdý dopad na měnu zápisu pro VŠECHNY
   * uživatele, ne jen na to, jak provozovnu vidí autor. Nedůvěryhodný autor dostane chybu ze
   * serveru (translateError níž), formulář to preventivně neomezuje.
   */
  protected readonly country = signal(this.countryService.country());
  protected readonly countryOptions = computed(() => {
    const fromServer = this.countryService.countries().map((c) => c.code);
    return fromServer.length > 0 ? fromServer : KNOWN_COUNTRIES;
  });
  protected readonly companyIdDigits = computed(() => COMPANY_ID_DIGITS[this.country()] ?? null);
  protected readonly hasCompanyRegistry = computed(() =>
    COUNTRIES_WITH_REGISTRY.includes(this.country()),
  );

  protected readonly icoLoading = signal(false);
  protected readonly icoError = signal<string | null>(null);

  // "Našli jsme podobné" — povinný krok před uložením (docs/datovy-model.md), server má navíc
  // tvrdou pojistku (uq_store_identity), tohle je jen včasné varování uživateli. V režimu
  // editace nedává smysl (obchod už existuje), viz onNameOrCityChange().
  protected readonly similarStores = signal<Store[]>([]);
  private similarCheckTimer?: ReturnType<typeof setTimeout>;

  private locationRequest = 0;
  private geocodeTimer?: ReturnType<typeof setTimeout>;
  /**
   * Zemi určil uživatel, účtenka nebo OSM — ne jen Nastavení. Taková se nesmí přepsat
   * geokódováním (u pohraničí mění i měnu zápisu) ani se adresa nehledá v jiných zemích.
   */
  private countryKnown = false;
  /** Zemi formulář převzal z nalezené adresy — určuje měnu cen, uživatel ji má zkontrolovat. */
  protected readonly countryFromAddress = signal(false);
  /** Předpoklad z Nastavení, než ho nahradila země nalezené adresy. */
  private assumedCountry: string | null = null;
  /** Bod, který se dohledal sám z předvyplněné adresy — oprava adresy ho smí zahodit. */
  private readonly autoCandidate = signal<GeocodeCandidate | null>(null);
  protected readonly foundFromAddress = computed(
    () => this.autoCandidate() != null && this.autoCandidate() === this.selectedCandidateRef(),
  );
  protected readonly locationMessage = signal<string | null>(null);
  protected readonly geocoding = signal(false);
  protected readonly geocodeCandidates = signal<GeocodeCandidate[]>([]);
  /**
   * Obce k adrese, kterou OSM nezná. Jen přesouvají mapu — poloha obchodu to není, takže se
   * neukládají a zemi formuláře nemění (tu převezme až označený bod).
   */
  protected readonly geocodeAreas = signal<GeocodeCandidate[]>([]);
  protected readonly mapFocus = signal<GeocodeCandidate | null>(null);
  protected readonly mapRequested = signal(false);
  /**
   * Bod se vybírá k adrese, kterou OSM nezná: zpětné hledání by ji přepsalo adresou nejbližšího
   * známého domu, smí tedy doplnit jen prázdná pole.
   */
  private keepAddress = false;
  protected readonly coordinates = signal('');
  protected readonly coordinatesInvalid = signal(false);
  protected readonly geocodeAttribution = signal<string | null>(null);
  protected readonly selectedCandidateRef = signal<GeocodeCandidate | null>(null);
  protected readonly manualLat = signal<number | null>(null);
  protected readonly manualLon = signal<number | null>(null);
  protected readonly locating = signal(false);
  /** Bod je pořád ten z převzaté provozovny — místo „použije se poloha z mapy" se řekne odkud. */
  protected readonly pointFromOsm = computed(() =>
    isOsmPoint(this.osmApplied(), this.manualLat(), this.manualLon()),
  );

  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const store = this.store();
      if (!store) return;
      this.name.set(store.name);
      this.chainId.set(store.chain?.id ?? null);
      this.selectedChain.set(store.chain ?? null);
      this.street.set(store.street ?? '');
      this.city.set(store.city);
      this.postalCode.set(store.postalCode ?? '');
      this.ico.set(store.ico ?? '');
      this.url.set(store.url ?? '');
      this.country.set(store.country);
      // Store (GraphQL) nevrací osmRef zvoleného kandidáta (jen core.store.osm_ref interně),
      // takže se u editace nedá obnovit "vybraný kandidát" — jen souřadnice samotné. Dokud
      // uživatel nehne se značkou na mapě, uloží se zpátky jako COMMUNITY (viz submit());
      // menší nepřesnost v provenienci, ne v samotné poloze.
      this.manualLat.set(store.lat);
      this.manualLon.set(store.lon);
    });
    effect(() => {
      const osm = this.osmCandidate();
      const prefill = this.prefill();
      if (this.store()) return;
      untracked(() => {
        if (osm) this.applyOsmCandidate(osm, this.osmAttribution(), prefill);
        else if (prefill) this.applyPrefill(prefill);
      });
    });
  }

  /**
   * Stejné chování jako mobilní StoreFormViewModel.applyReceiptPrefill: vyplní pole, řetězec
   * dohledá přesnou shodou s číselníkem (OCR čte „ALBERT" → Albert) a spustí kontrolu
   * podobných obchodů. ARES se sám nevolá — IČO z účtenky je sídlo firmy, ne provozovna.
   */
  private applyPrefill(prefill: StorePrefill): void {
    // Formulář, který už převzal provozovnu z OSM, se na účtenku nepřepne — picker po založení
    // vstup `osmCandidate` vynuluje a efekt by jinak zavírající se formulář přepsal.
    if (this.prefilled() || this.osmApplied()) return;
    this.prefilled.set(true);
    // První: hledání řetězce i ověření IČO závisí na zemi.
    this.applyReceiptCountry(prefill);
    if (prefill.name) this.name.set(prefill.name);
    if (prefill.street) this.street.set(prefill.street);
    if (prefill.city) this.city.set(prefill.city);
    if (prefill.postalCode) this.postalCode.set(prefill.postalCode);
    if (prefill.ico) this.ico.set(prefill.ico);
    this.onNameOrCityChange();
    this.prefillChain(prefill.name);
    this.autoGeocode();
  }

  /**
   * Souřadnice k předvyplněné adrese se dohledají samy, ať obchod z účtenky nevznikne bez
   * polohy. Mapa se přitom neotevře, dokud si to uživatel nezapne v Nastavení — dlaždice se
   * stahují jen na výslovné přání (docs/soukromi.md). Bez ulice by Nominatim vrátil jen střed obce. Mobilní protějšek:
   * StoreFormViewModel.scheduleGeocode.
   */
  private autoGeocode(): void {
    if (this.store() || !this.prefilled() || this.currentLat() != null) return;
    // Uživatel čeká na GPS — automatické hledání by její odpověď zahodilo jako zastaralou.
    if (this.locating()) return;
    if (!this.street().trim() || !this.city().trim()) return;
    this.geocode(true);
  }

  /**
   * Ruční oprava adresy nebo země: bod dohledaný sám ani nevybraná nabídka ke staré adrese už
   * neplatí, hledá se znovu. Bod, který uživatel vybral, zůstává.
   */
  onAddressChange(): void {
    clearTimeout(this.geocodeTimer);
    this.clearAreas();
    if (!this.prefilled()) return;
    if (this.foundFromAddress()) {
      this.selectedCandidateRef.set(null);
      this.revertAdoptedCountry();
    }
    if (!this.selectedCandidateRef()) this.geocodeCandidates.set([]);
    this.geocodeTimer = setTimeout(() => this.autoGeocode(), GEOCODE_DEBOUNCE_MS);
  }

  /** Bod je vybraný, obec dosloužila; `keepAddress` platí dál i pro doladění značky. */
  private leaveAreas(): void {
    this.geocodeAreas.set([]);
    this.mapFocus.set(null);
  }

  /** Poloha se našla bez kliknutí — mapa se otevře, jen když si to uživatel zapnul v Nastavení. */
  private openMapIfAllowed(): void {
    if (this.autoOpenMap.isAllowedNow()) this.mapRequested.set(true);
  }

  private clearAreas(): void {
    this.leaveAreas();
    this.keepAddress = false;
  }

  /** Přesune mapu na obec, bod nevybírá. */
  focusArea(area: GeocodeCandidate): void {
    this.mapFocus.set(area);
    void this.locationMap()?.show();
  }

  /** Souřadnice opsané z jiné mapy — ruční bod jako klik do mapy, ale adresu nepřepisují. */
  applyCoordinates(): void {
    const point = parseCoordinates(this.coordinates());
    this.coordinatesInvalid.set(!point);
    if (!point) return;
    void this.locationMap()?.show();
    this.setManualPoint(point);
    // Platí i pro následné doladění značky na mapě.
    this.keepAddress = true;
    this.fillAddress(point.lat, point.lon, false);
  }

  private setManualPoint(point: MapPoint): void {
    clearTimeout(this.geocodeTimer);
    this.leaveAreas();
    this.selectedCandidateRef.set(null);
    this.manualLat.set(point.lat);
    this.manualLon.set(point.lon);
  }

  private applyReceiptCountry(prefill: StorePrefill): void {
    const country = prefill.country;
    if (!country || !this.countryOptions().includes(country)) return;
    this.countryKnown = true;
    this.changeCountry(country);
  }

  /**
   * Stejné chování jako mobilní StoreFormViewModel.applyOsmCandidate: název, adresa, země a bod
   * jdou z OSM (pravidla v osmCandidateFormValues), řetězec jen při přesné shodě značky
   * s vlastním číselníkem. Z účtenky zůstává IČO — vlastní data, OSM ho nenese; ARES se sám
   * nevolá, IČO z účtenky je sídlo firmy, ne provozovna.
   *
   * Mapa se sama otevře, jen když si to uživatel zapnul v Nastavení: dlaždice se z prohlížeče
   * stahují jen na výslovné přání (LocationMap, docs/soukromi.md). Bod se uloží i tak a formulář řekne, odkud je.
   */
  private applyOsmCandidate(
    candidate: OsmStoreCandidate,
    attribution: string | null,
    receipt: StorePrefill | null,
  ): void {
    if (this.osmApplied()?.osmRef === candidate.osmRef) return;
    const values = osmCandidateFormValues(candidate, receipt, this.countryOptions());
    this.osmApplied.set(candidate);
    this.osmAttributionText.set(attribution);
    this.name.set(values.name);
    this.street.set(values.street);
    this.city.set(values.city);
    this.postalCode.set(values.postalCode);
    if (values.country) {
      this.countryKnown = true;
      this.changeCountry(values.country);
    } else if (receipt) this.applyReceiptCountry(receipt);
    const ico = receipt?.ico?.trim();
    if (ico) this.ico.set(ico);
    this.icoFromReceipt.set(!!ico);
    this.selectedCandidateRef.set(null);
    this.geocodeCandidates.set([]);
    this.manualLat.set(values.lat);
    this.manualLon.set(values.lon);
    this.openMapIfAllowed();
    this.prefillChain(candidate.brand);
    this.onNameOrCityChange();
  }

  /**
   * Řetězec se vyplní JEN při přesné shodě s vlastním číselníkem — `core.retail_chain` je
   * kurátorský, nový řetězec z OSM ani z účtenky nevzniká. U nezávislého obchodu bývá značka
   * totéž co název; vyplnit ji natvrdo by ukázalo řetězec, který na nic neodkazuje.
   */
  private prefillChain(query: string | null | undefined): void {
    const brand = query?.trim();
    if (!brand) return;
    this.prefillBrand = brand;
    const country = this.country();
    this.chainSubscription?.unsubscribe();
    this.chainSubscription = this.storeService.chains(brand, country).subscribe({
      next: (chains) => {
        const match = unambiguousChain(brand, chains);
        if (!match || match.country !== this.country()) return;
        this.chainOptions.set(chains);
        this.onChainSelect(match.id);
        this.prefillBrand = brand;
        if (this.name().toLowerCase() === match.name.toLowerCase()) this.name.set(match.name);
      },
      // Našeptávač je jen doporučující — chyba dotazu nesmí blokovat založení obchodu.
      error: () => undefined,
    });
  }

  // Metoda, ne computed() — translate() není signálově reaktivní na změnu jazyka, appka na ni
  // reaguje přes reRenderOnLangChange (app.config.ts, stejný vzor jako price-chart.ts).
  protected companyIdLabel(): string {
    return this.transloco.translate(`store.companyId.label.${this.country()}`);
  }

  /** Appka zatím zná jména jen pro CZ/SK/PL — chybějící překlad zobrazí rovnou kód země. */
  protected countryOptionLabel(code: string): string {
    const key = `store.form.country.${code}`;
    const translated = this.transloco.translate(key);
    return translated === key ? code : translated;
  }

  onCountryChange(code: string): void {
    this.countryKnown = true;
    this.countryFromAddress.set(false);
    this.changeCountry(code);
    this.onAddressChange();
  }

  /** Země nalezené adresy — jen dokud je ta ve formuláři pouhý předpoklad z Nastavení. */
  private adoptCountry(code: string | null | undefined): void {
    if (this.store() || this.countryKnown || !code || code === this.country()) return;
    if (!this.countryOptions().includes(code)) return;
    this.assumedCountry ??= this.country();
    this.changeCountry(code);
    this.countryFromAddress.set(true);
  }

  /** Země převzatá ze zahozeného bodu by jinak určila zemi dalšího hledání i měnu cen. */
  private revertAdoptedCountry(): void {
    if (!this.countryFromAddress() || !this.assumedCountry) return;
    this.countryFromAddress.set(false);
    this.changeCountry(this.assumedCountry);
  }

  /** Řetězec i rozběhnuté dotazy patří staré zemi — stejný název má v každé zemi jiný řetězec. */
  private changeCountry(code: string): void {
    if (code === this.country()) return;
    this.country.set(code);
    clearTimeout(this.chainSearchTimer);
    this.chainSubscription?.unsubscribe();
    this.chainSearching.set(false);
    this.chainOptions.set([]);
    if (this.selectedChain() && this.selectedChain()?.country !== code) {
      this.chainId.set(null);
      this.selectedChain.set(null);
    }
    // Značka z účtenky nebo mapy platí dál, jen se hledá v nové zemi.
    if (!this.chainId()) this.prefillChain(this.prefillBrand);
  }

  /** Aktuálně zvolený bod (kandidát z geokódování, nebo ruční/přenesená poloha) pro mapu. */
  protected currentLat(): number | null {
    return this.selectedCandidateRef()?.lat ?? this.manualLat();
  }

  protected currentLon(): number | null {
    return this.selectedCandidateRef()?.lon ?? this.manualLon();
  }

  onMapPointSelected(point: MapPoint): void {
    this.setManualPoint(point);
    this.fillAddress(point.lat, point.lon, !this.keepAddress);
  }

  onNameOrCityChange(): void {
    clearTimeout(this.similarCheckTimer);
    // V režimu editace nedává "našli jsme podobné" smysl — obchod už existuje.
    if (this.store() || !this.name().trim() || !this.city().trim()) {
      this.similarStores.set([]);
      return;
    }
    this.similarCheckTimer = setTimeout(() => {
      this.storeService.search(this.name().trim(), this.city().trim(), 5).subscribe({
        next: (result) => this.similarStores.set(result.items),
        // Kontrola podobných je jen doporučující — chyba dotazu nesmí blokovat založení.
        error: () => {},
      });
    }, SIMILAR_CHECK_DEBOUNCE_MS);
  }

  onChainSearch(query: string): void {
    clearTimeout(this.chainSearchTimer);
    this.chainSearchTimer = setTimeout(() => {
      this.chainSearching.set(true);
      this.chainSubscription?.unsubscribe();
      this.chainSubscription = this.storeService
        .chains(query.trim() || null, this.country())
        .subscribe({
          next: (chains) => {
            this.chainOptions.set(chains);
            this.chainSearching.set(false);
          },
          error: () => this.chainSearching.set(false),
        });
    }, CHAIN_SEARCH_DEBOUNCE_MS);
  }

  onChainSelect(id: string | null): void {
    // Ruční výběr i zrušení mají přednost před značkou z účtenky nebo mapy.
    this.prefillBrand = null;
    this.chainId.set(id);
    const chain = this.displayChainOptions().find((c) => c.id === id) ?? null;
    this.selectedChain.set(chain);
    // Předvyplní název JEN pokud je pole ještě prázdné — rozepsaný název výběr nikdy nepřepíše.
    if (chain && !this.name().trim()) {
      this.name.set(chain.name);
      this.onNameOrCityChange();
    }
  }

  lookupIco(): void {
    const digits = this.companyIdDigits();
    const shapeOk = digits != null && new RegExp(`^\\d{${digits}}$`).test(this.ico().trim());
    if (!shapeOk) {
      this.icoError.set(
        this.transloco.translate('store.companyId.shapeInvalid', {
          label: this.companyIdLabel(),
          digits,
        }),
      );
      return;
    }
    this.icoLoading.set(true);
    this.icoError.set(null);
    this.storeService.companyByIco(this.ico().trim()).subscribe({
      next: (company) => {
        this.icoLoading.set(false);
        if (!company) {
          this.icoError.set(this.transloco.translate('store.companyId.notFoundInRegistry'));
          return;
        }
        if (!this.name().trim()) this.name.set(company.name);
        if (!this.street().trim() && company.street) this.street.set(company.street);
        if (!this.city().trim() && company.city) this.city.set(company.city);
        if (!this.postalCode().trim() && company.postalCode)
          this.postalCode.set(company.postalCode);
      },
      error: (err) => {
        this.icoLoading.set(false);
        this.icoError.set(translateError(err, this.transloco));
      },
    });
  }

  /** `auto` = dohledání bez kliknutí: mapu otevře jen se svolením z Nastavení a prázdný výsledek nehlásí. */
  geocode(auto = false): void {
    if (!this.city().trim()) return;
    clearTimeout(this.geocodeTimer);
    const address = [this.street(), this.city(), this.postalCode(), this.country()].join('|');
    this.geocoding.set(true);
    const request = ++this.locationRequest;
    this.locating.set(false);
    this.locationMessage.set(null);
    // Jen nabídka obcí: `keepAddress` platí, dokud se adresa nezmění (onAddressChange) — bod
    // označený během opakovaného hledání by jinak přepsal adresu z účtenky.
    this.leaveAreas();
    this.storeService
      .geocode(
        this.street().trim() || null,
        this.city().trim(),
        this.postalCode().trim() || null,
        this.country(),
        !this.store() && !this.countryKnown,
      )
      .subscribe({
        next: (result) => {
          if (request !== this.locationRequest) return;
          if (
            address !== [this.street(), this.city(), this.postalCode(), this.country()].join('|')
          ) {
            this.geocoding.set(false);
            return;
          }
          this.geocodeCandidates.set(result.candidates);
          this.geocodeAttribution.set(result.attribution);
          this.geocoding.set(false);
          // I když se nenajde ani obec — zapsaná adresa je pořád lepší než nejbližší známý dům.
          // Výpadek nic neříká, ochrana z předchozího hledání zůstává.
          if (result.status !== OsmLookupStatus.Unavailable) {
            this.keepAddress = result.candidates.length === 0;
          }
          if (result.candidates.length === 1) {
            const [candidate] = result.candidates;
            this.autoCandidate.set(auto ? candidate : null);
            if (auto) {
              this.usePoint(candidate);
              this.openMapIfAllowed();
            } else this.selectCandidate(candidate);
          } else if (result.candidates.length > 1) {
            // Nový seznam kandidátů znamená novou volbu — dosavadní bod se musí zahodit, jinak
            // by submit() uložil souřadnice i osmRef kandidáta k PŘEDCHOZÍ adrese. Prázdný
            // seznam a chyba bod naopak zachovají (docs/overeni-zadavani-obchodu.md).
            this.selectedCandidateRef.set(null);
            this.manualLat.set(null);
            this.manualLon.set(null);
          } else if (result.status === OsmLookupStatus.Unavailable) {
            this.locationMessage.set(this.transloco.translate('store.location.unavailable'));
          } else if (result.areas.length > 0) {
            this.geocodeAreas.set(result.areas);
            if (result.areas.length === 1) this.mapFocus.set(result.areas[0]);
            if (!auto) void this.locationMap()?.show();
            else if (result.areas.length === 1) this.openMapIfAllowed();
          } else if (!auto) {
            this.locationMessage.set(this.transloco.translate('store.location.notFound'));
          }
        },
        error: () => {
          if (request !== this.locationRequest) return;
          this.locationMessage.set(this.transloco.translate('store.location.notFound'));
          this.geocodeCandidates.set([]);
          this.geocoding.set(false);
        },
      });
  }

  selectCandidate(candidate: GeocodeCandidate): void {
    void this.locationMap()?.show();
    this.usePoint(candidate);
    this.fillAddress(candidate.lat, candidate.lon, false);
  }

  /**
   * Jen bod, jeho `osmRef` a země. Automatický nález adresu NEDOPLŇUJE: text z OSM, který si
   * nikdo nevyžádal, by se uložil jako vlastní data (`dataOrigin` OWN, docs/datovy-model.md).
   */
  private usePoint(candidate: GeocodeCandidate): void {
    this.adoptCountry(candidate.country);
    this.selectedCandidateRef.set(candidate);
    this.manualLat.set(null);
    this.manualLon.set(null);
  }

  private fillAddress(lat: number, lon: number, replace: boolean): void {
    const request = ++this.locationRequest;
    const before = {
      street: this.street(),
      city: this.city(),
      postalCode: this.postalCode(),
    };
    this.geocoding.set(false);
    this.locating.set(true);
    this.locationMessage.set(null);
    this.storeService.reverseGeocode(lat, lon).subscribe({
      next: (result) => {
        if (request !== this.locationRequest) return;
        this.locating.set(false);
        this.geocodeAttribution.set(result.attribution);
        // Výpadek Nominatimu není "tady žádná adresa není" — pole zůstanou, jak jsou, jinak
        // by klik do mapy smazal adresu vyplněnou ručně nebo převzatou z OpenStreetMap.
        if (result.status === OsmLookupStatus.Unavailable) {
          this.locationMessage.set(this.transloco.translate('store.location.unavailable'));
          return;
        }
        for (const key of ['street', 'city', 'postalCode'] as const) {
          // Pole, které uživatel mezitím přepsal, zůstává jeho. Při replace (klik do mapy =
          // celá adresa nového bodu) se chybějící část MAŽE — jinak by po ulici zbyl kus
          // předchozí adresy a vznikla by smíchaná, ale zdánlivě platná adresa.
          if (this[key]() !== before[key]) continue;
          if (replace) this[key].set(result[key] ?? '');
          else if (!before[key].trim() && result[key]) this[key].set(result[key]!);
        }
        this.adoptCountry(result.country);
        if (!result.street && !result.city && !result.postalCode)
          this.locationMessage.set(this.transloco.translate('store.location.notFound'));
        this.onNameOrCityChange();
      },
      error: () => {
        if (request !== this.locationRequest) return;
        this.locating.set(false);
        this.locationMessage.set(this.transloco.translate('store.location.notFound'));
      },
    });
  }

  useMyLocation(): void {
    if (!navigator.geolocation) return;
    // Lístek se bere HNED, ne až v fillAddress — čekání na GPS trvá a uživatel mezitím může
    // stisknout "Najít souřadnice"; opožděná poloha by pak novější hledání přebila.
    const request = ++this.locationRequest;
    clearTimeout(this.geocodeTimer);
    this.geocoding.set(false);
    this.locating.set(true);
    this.locationMessage.set(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (request !== this.locationRequest) return;
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        // Syrová hodnota schválně: manualLat/Lon je souřadnice PROVOZOVNY (uloží se do
        // core.store), zaokrouhlení by ji degradovalo. Pro Nominatim zaokrouhluje server
        // (GeocodingService.reverseGeocode, docs/soukromi.md).
        this.manualLat.set(lat);
        this.manualLon.set(lon);
        this.selectedCandidateRef.set(null);
        this.leaveAreas();
        void this.locationMap()?.show();
        this.fillAddress(lat, lon, false);
      },
      () => {
        // Odmítnutí přístupu k poloze — obchod jde uložit i bez souřadnic, viz šablona.
        if (request !== this.locationRequest) return;
        this.locating.set(false);
        // Hledání podle adresy ustoupilo GPS, bez ní se dokončí.
        this.autoGeocode();
      },
    );
  }

  isValid(): boolean {
    return (
      this.name().trim().length > 0 &&
      this.city().trim().length > 0 &&
      this.isIcoShapeValid() &&
      this.isUrlShapeValid()
    );
  }

  isIcoShapeValid(): boolean {
    const ico = this.ico().trim();
    if (ico === '') return true;
    const digits = this.companyIdDigits();
    return digits == null || new RegExp(`^\\d{${digits}}$`).test(ico);
  }

  /** Jen tvar (http/https + host) — appka odkaz nikdy nenačítá, viz backend UrlValidation. */
  isUrlShapeValid(): boolean {
    const url = this.url().trim();
    if (url === '') return true;
    try {
      const parsed = new URL(url);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host !== '';
    } catch {
      return false;
    }
  }

  submit(): void {
    if (!this.isValid()) return;
    this.saving.set(true);
    this.saveError.set(null);
    const { lat, lon, geoSource, osmRef, dataOrigin } = storeGeoFields({
      geocodeCandidate: this.selectedCandidateRef(),
      osmCandidate: this.osmApplied(),
      manualLat: this.manualLat(),
      manualLon: this.manualLon(),
    });

    const editingStore = this.store();
    const request = editingStore
      ? this.storeService.update(
          editingStore.id,
          this.buildUpdateInput(lat, lon, geoSource, osmRef),
        )
      : this.storeService.create({
          name: this.name().trim(),
          chainId: this.chainId(),
          street: this.street().trim() || null,
          city: this.city().trim(),
          postalCode: this.postalCode().trim() || null,
          country: this.country(),
          ico: this.ico().trim() || null,
          lat,
          lon,
          geoSource,
          osmRef,
          dataOrigin,
          url: this.url().trim() || null,
        });

    request.subscribe({
      next: (store) => {
        this.saving.set(false);
        this.created.emit(store);
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(translateError(err, this.transloco));
      },
    });
  }

  /**
   * Patch nad core.store_user_edit — prázdné pole, které dřív mělo hodnotu, se pošle jako
   * "vymazat". `country` je výjimka: server ji NEUKLÁDÁ do patche, ale rovnou do globální
   * provozovny (gatováno důvěrou, viz country signál výš) — posílá se pořád, i beze změny,
   * server sám pozná no-op podle rovnosti s aktuální hodnotou.
   */
  private buildUpdateInput(
    lat: number | null,
    lon: number | null,
    geoSource: GeoSource | null,
    osmRef: string | null,
  ): UpdateStoreInput {
    return {
      name: this.name().trim(),
      chainId: this.chainId(),
      clearChain: this.chainId() == null,
      street: this.street().trim() || null,
      clearStreet: this.street().trim() === '',
      city: this.city().trim(),
      postalCode: this.postalCode().trim() || null,
      clearPostalCode: this.postalCode().trim() === '',
      country: this.country(),
      ico: this.ico().trim() || null,
      clearIco: this.ico().trim() === '',
      lat,
      lon,
      geoSource,
      osmRef,
      url: this.url().trim() || null,
      clearUrl: this.url().trim() === '',
    };
  }
}
