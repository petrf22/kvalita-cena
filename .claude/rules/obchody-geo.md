---
paths:
  - "backend/src/main/java/**/*Store*"
  - "backend/src/main/java/**/*Osm*"
  - "backend/src/main/java/**/*Overpass*"
  - "backend/src/main/java/**/*Geocod*"
  - "frontend/src/app/features/store-detail/**"
  - "mobile/app/src/main/java/cz/kvalitacena/ui/store/**"
  - "mobile/app/src/main/java/cz/kvalitacena/ui/common/GeoDistance*"
---

# Pasti: obchody, OSM a poloha

- **Nabídka obchodů z OpenStreetMap se ptá Overpassu, ne Nominatimu** (`OverpassPoiService`) —
  Nominatimova usage policy hledání POI podle kategorie zakazuje. Výpadek se hlásí jako
  `status: UNAVAILABLE`, nikdy jako prázdný seznam, jinak by uživatel při nedostupnosti zakládal
  duplicity; selhání se proto NEcachuje (stejně jako v `GeocodingService`, kde do cache jde jen
  skutečně prázdná odpověď). Potvrzený kandidát se ukládá s `core.store.data_origin = 'OSM_DERIVED'` —
  `geo_source` na to nestačí, ta odpovídá na jinou otázku: `geo_source` je původ BODU,
  `data_origin` původ TEXTU (`docs/datovy-model.md`, pravidlo 1).
- **Vzdálenost obchodu počítá KLIENT, ne server** (`ui/common/GeoDistance.kt`) — serveru se
  posílá poloha zaokrouhlená na ~110 m a `nearbyStores` hledá s okruhem zvětšeným o tuhle chybu
  (`ROUNDING_SLACK_M`), takže dofiltrovat a seřadit podle skutečné vzdálenosti umí jen zařízení,
  které zná přesnou polohu (`docs/soukromi.md`).
- **Nominatim adresu z jiné země nenajde — vrátí 0 výsledků, ne chybu** (slovenská adresa
  s `country=CZ`), a totéž udělá se slovem „ulica"/„ul." v názvu. Země z Nastavení je u obchodu
  z účtenky jen předpoklad: klient s ní posílá `searchOtherCountries = true` a zemi převezme
  z `GeocodeCandidate.country`. Doloženou zemi (účtenka, OSM, volba uživatele — `countryKnown` ve
  formuláři na webu i mobilu) geokódování nikdy nepřepíše, určuje měnu cen. Zahodí-li oprava
  adresy samo dohledaný bod, musí se s ním vrátit i země z něj převzatá.
- **Nominatim tiše přejde neshodu PSČ** — hledání ve všech zemích vrátí stejnojmenné místo jinde
  (slovenský Smolník → slovinský Smolnik). `GeocodingService` proto cizí nález s jiným regionem
  PSČ zahazuje; nové hledání napříč zeměmi musí totéž.
- **`GeocodeResult.areas` není poloha obchodu**, jen střed obce pro mapu, když dům OSM nezná.
  Nepatří do `candidates` (jediný kandidát se sám uloží jako bod) ani do `lookup`, ze kterého
  bere bod `osmStoresAtAddress`.
- **Mapa se bez klepnutí otevře jen se svolením z Nastavení** (`openMapIfAllowed` na webu
  i mobilu) — otevření stahuje dlaždice přímo od poskytovatele (`docs/soukromi.md`).
