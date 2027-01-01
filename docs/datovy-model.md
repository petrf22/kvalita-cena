# Datový model

Zdroj pravdy pro schéma je Liquibase: `backend/src/main/resources/db/changelog/`. Tento
dokument vysvětluje ROZHODNUTÍ za schématem — proč jsou tabulky rozdělené tak, jak jsou —
ne úplný výpis sloupců (ten je v changelogu, tam by z něj snadno rozjel nesoulad).

## Oddělení schémat kvůli ODbL

```
core   vlastní komunitní data (katalog, obchody, ceny, recenze, ...)
auth   účty, přihlašovací výzvy, tokeny
agg    předpočítané agregáty pro grafy
off    data z Open Food Facts — hromadně/podstatně se nekopírují do core.*
osm    souřadnice provozoven z OpenStreetMap — schéma zatím nemá jedinou tabulku, je to
       rezervace pro budoucí synchronizaci; dnešní jediný dotek s OSM je jednotlivě
       zvolený geokódovaný výsledek uložený do core.store, viz níž
fx     kurzovní lístek ČNB (docs/lokalizace.md, "Kurzovní lístek a zobrazovací měna") —
       na rozdíl od off/osm sem appka sama PÍŠE, denně (ExchangeRateSyncService, hotovo)
ai     fronta a syrové výstupy strojového zpracování (docs/ai.md) — dnes ai.receipt_job,
       vytěžený text účtenek; mimo čistý export, strojový odhad se dá přepočítat jindy jinak
```

Open Food Facts **i OpenStreetMap** jsou pod licencí ODbL se share-alike podmínkou. ODbL
rozlišuje **odvozenou** databázi (share-alike se vztáhne na celek) a **kolektivní** databázi
(nezávislá data u sebe mohou zůstat pod vlastní licencí, viz ODbL 1.0 a OSMF Collective
Database Guideline) — smíchání dat proto automaticky nerozšiřuje share-alike na celou appku
tak jednoznačně, jak by se čekalo. Oddělení schémat níž je proto **projektová bezpečnostní
politika, zvolená vědomě přísněji, než licence vyžaduje** — konzervativní, ne právně nutná.
Na OSM se přitom snadno zapomíná, protože souřadnice nevypadají jako "databáze" — jsou to
jen dvě čísla u obchodu.

Pravidla, která to drží čisté:

1. Žádný **hromadný ani podstatný výřez** `off.*`/`osm.*` se nekopíruje do `core.*`. Spojení
   vzniká až při čtení v service vrstvě; UI vždy uvede zdroj a licenci. Dvě výjimky, obě
   omezené na **jeden záznam, který si člověk vybral a potvrdil**:
   - jednotlivě zvolený geokódovaný výsledek (lat/lon + `osm_ref` konkrétního kandidáta) se
     uložit smí, s `geo_source` jako značkou původu — viz `core.store.geo_source` níž. Odtud
     pochází jen BOD, ne text, takže `data_origin` zůstává `OWN`;
   - jednotlivě zvolená **provozovna z nabídky `nearbyOsmStores`/`osmStoresAtAddress`**
     (Overpass, kolem polohy nebo kolem adresy z hlavičky účtenky) smí přinést
     i název a adresu — ty se značí `data_origin = 'OSM_DERIVED'` a vypadávají z „čistého"
     exportu podle pravidla 3, stejně jako `OFF_DERIVED` u zboží.

   Co hranici proti hromadnému importu drží, je konfigurace, ne dobrá vůle:
   `app.external.overpass.max-radius-km` a `max-results` (nabídka je vždy hrst záznamů kolem
   jednoho bodu), jedno lidské potvrzení na řádek a žádná perzistence syrové odpovědi —
   Caffeine cache v `OverpassPoiService` je jen v paměti a s TTL, do `core.*` ani `osm.*`
   nezapisuje nic. **Hromadný import z OSM/Overpass zůstává zakázaný** (`docs/nasazeni.md`).

   Slabina, kterou je poctivé pojmenovat: `dataOrigin` posílá klient (`CreateStoreInput`).
   Server hlídá jen konzistenci (`OSM_DERIVED` vyžaduje `osmRef`, `OFF_DERIVED` u obchodu
   odmítne a `geo_source = OSM` jen doplní, když klient původ bodu neposlal — bod posunutý
   uživatelem na mapě zůstává `COMMUNITY`, protože `geo_source` je původ BODU, ne textu),
   ne pravdivost. Směr možného zneužití je „podhlásit" — tedy přesně stav před zavedením
   sloupce, ne zhoršení. Případné zpřísnění: server by si pamatoval, jaké `osm_ref` komu
   nedávno vydal, a při `createStore` to ověřil.
2. Pokud uživatel ručně opíše údaj z OFF do `core.product`, nastaví se
   `data_origin = 'OFF_DERIVED'` a tenhle produkt se vyloučí z "čistého" exportu. Totéž platí
   pro `core.store.data_origin = 'OSM_DERIVED'` (viz pravidlo 1).
3. Čistý export vlastních dat: `pg_dump --schema=core --schema=agg` — z něj musí vypadnout
   (nebo být označené) řádky s `data_origin <> 'OWN'`, a to v `core.product` i `core.store`.
   **Pozor:**
   `core.product_review.user_id` (hodnocení kvality a text recenze, viz níže) se do „čistého"
   exportu nesmí dostat beze změny — je to jediné místo mezi exportovanými tabulkami `core.*`,
   kde vazba na uživatele nepodléhá pseudonymizaci po 180 dnech (na rozdíl od `price_observation.submitter_id`,
   viz `docs/soukromi.md`). Export musí sloupec vynechat nebo hashovat, jinak GDPR záruka
   „starší příspěvky už o mně nikdo nedohledá" pro `pg_dump` ticho neplatí.
   Totéž platí pro `core.receipt.owner_user_id` — účtenky jsou soukromý přehled nákupu
   a do čistého exportu nepatří vůbec (`--exclude-table-data='core.receipt*'`).
   Stejně tak zpětná vazba (`--exclude-table-data='core.feedback*'`): vlákna a zprávy jsou
   soukromá konverzace uživatele se správcem (`user_id`, interní poznámky, důvody blokací)
   a `feedback_rating` jen interní podnět — nic z toho není komunitní data. Úplný příkaz:
   `pg_dump --schema=core --schema=agg --exclude-table-data='core.receipt*'
   --exclude-table-data='core.feedback*'`.
   V `core.retail_chain` je před zveřejněním exportu potřeba vyprázdnit `note` — interní poznámka
   správce (`docs/retezce.md`).
4. Aplikační DB uživatel má na `off`/`osm` jen `SELECT` mimo dedikovaný synchronizační job —
   technická pojistka, ne jen dohoda v hlavě. (U `osm` je to dnes bezpředmětné — schéma je
   prázdné.)

`core.store.geo_source` rozlišuje `COMMUNITY` (zadal uživatel) od `OSM` (převzato) —
i tak souřadnice zůstávají v `core.store`, protože jsou to fakta o konkrétní provozovně
potřebná pro běžný provoz appky (vyhledávání), ne surová OFF/OSM data k re-exportu.

`core.store.geo_source` a `core.store.data_origin` odpovídají na dvě různé otázky a je snadné
je splést: `geo_source` říká, odkud je BOD, `data_origin` odkud je TEXT. Obchod, u kterého si
uživatel napsal adresu sám a jen si nechal dohledat souřadnice, má proto `geo_source = 'OSM'`
a `data_origin = 'OWN'` — a je to tak správně.

## `core.price_observation` — jádro celé aplikace

Čtyři rozhodnutí, která by se zpětně opravovala nejhůř:

**Jednotková cena se počítá jako `GENERATED ALWAYS ... STORED` sloupec**
(`price_amount / NULLIF(net_content_base, 0)`), ne v Javě. Díky tomu je konzistentní
napříč všemi cestami zápisu (import, ruční oprava v DB) a jde podle ní přímo indexovat.
Liquibase `createTable` neumí generated sloupce vyjádřit přímo — proto je v changelogu
zvlášť `ALTER TABLE ... ADD COLUMN` (viz `2026-07-26/05-price-observation.yaml`).

**`net_content_base` je SNAPSHOT, ne odkaz na aktuální produkt.** Kdyby někdo později
opravil gramáž produktu (500 g → 450 g), přepsalo by to zpětně jednotkové ceny celé
historie a graf by najednou "lhal" o minulosti. Jediná výjimka: přesun cen na jiné zboží při
dopárování zboží z účtenky a při moderátorském sloučení duplicit (`ProductMergeUnits`,
`docs/reputace.md`, „Zboží z účtenky" a „Zboží bez čárového kódu") — cena za balení neznámé velikosti
převezme gramáž cíle, protože dopárování i sloučení je výslovné tvrzení „to balení bylo tohle
zboží". Nejde o opravu gramáže, ale o zjištění, co se vlastně koupilo; bez toho by se 19,90 Kč
za kelímek agregovalo jako 19,90 Kč/kg. Známý snapshot (například 0,5 kg z osobního patche
autora ceny) se nepřepisuje nikdy. Ceny, jejichž význam převést nejde, se nepřesunou
(`RECEIPT_ITEM_REMATCH_UNIT_MISMATCH`, `MODERATION_PRODUCT_MERGE_UNIT_MISMATCH`).

**`observed_at` ≠ `created_at`.** `observed_at` je, kdy uživatel cenu VIDĚL (může být
offline zápis z mobilu, doplněný později); `created_at` je, kdy záznam skutečně došel na
server. Agregace a grafy pracují s `observed_at`.

**`price_kind` je součástí klíče každého agregátu.** `REGULAR`, `PROMO`, `CLUB_CARD`,
`CLEARANCE`, `MULTIBUY` se nikdy nemíchají do jedné řady — klubová cena zvlášť je pro
misi projektu podstatná: kdo nemá věrnostní kartu, platí jinou cenu, a přesně to má být
vidět, ne zprůměrované pryč. **Unikátnost observace zahrnuje druh ceny** — u regálu bývá
cenovka dvojitá i trojitá (běžná/klubová/množstevní), takže `uq_price_observation_
submitter_kind_per_day` dovoluje nejvýš jeden záznam na uživatele/produkt/obchod/den/druh
ceny, ne jen na den. Ceny z jedné cenovky se zapisují jedním voláním
`submitObservations` (`SubmitObservationsInput.prices`) v jedné transakci — kolize
jediného druhu ceny shodí **celou dávku** (uživatel má jeden formulář, ne pět opakovaných
zápisů), a celá dávka dělá jen jednu položku `agg.recompute_queue`.

**Platnost akce (`promo_valid_from`/`promo_valid_to`) se filtruje při čtení, ne v agregaci.**
Obě pole jsou nepovinná a smí je mít jen `PROMO` — `promo_valid_from` nesmí být v budoucnu,
protože se zapisuje cena, kterou uživatel VIDĚL v regále, ne cena z letáku, která ještě
nezačala platit (ta má vlastní tabulku `core.price_announcement`, viz „Akční letáky“ níž
a `docs/letaky.md`). `agg.price_current.promo_valid_to` drží `MAX(promo_valid_to)` napříč observacemi
buňky (raději akci zobrazit o něco déle než skrýt ještě platnou) — `PriceAggregationService`
ho jen dopočítává, samotné vyřazení vypršelé akce z `Product.prices` dělá až
`ProductGraphQlController` při čtení. Žádný noční job, žádný přepočet navíc: historie v
`agg.price_daily` a počet přispěvatelů ve `ProductStats` se vypršením akce nemění.

### Vnitroobchodní kódy vs. globální EAN

`core.product_code.code_type`:
- `GTIN` — normalizovaný EAN na **GTIN-14** (doplněný nulami zleva), platí globálně.
- `PLU` — kód bez celostátní databáze (typicky ovoce/zelenina).
- `STORE_INTERNAL` — kódy váhového zboží (`28xxxxxxxxxxx` apod.), které **nesou v sobě
  cenu** a v každém řetězci znamenají něco jiného. Mají **povinný `chain_id`**
  (`chk_product_code_chain_scope`) a NIKDY se nepoužijí jako globální identifikátor napříč
  řetězci — to je nejčastější tichá chyba podobných projektů.

Unikátnost `(code, code_type, COALESCE(chain_id, 0))` je proto raw SQL unique index, ne
prostý sloupcový `unique: true` — potřebuje `COALESCE`, protože globální GTIN kódy mají
`chain_id IS NULL` a přesto musí zůstat jedinečné.

### Past: `date_trunc` není IMMUTABLE

Unikátní index „1 záznam / uživatel / produkt / obchod / den / druh ceny"
(`uq_price_observation_submitter_kind_per_day`) potřeboval `date_trunc('day', observed_at)` ve
výrazu indexu. `date_trunc(text, timestamptz)` je ale jen `STABLE` (výsledek závisí na
timezone session), ne `IMMUTABLE`, takže ho Postgres do indexu odmítne
(`functions in index expression must be marked IMMUTABLE`). Řešení: vlastní immutable
wrapper `core.day_utc(TIMESTAMPTZ) RETURNS DATE` s pevným `AT TIME ZONE 'UTC'`
(`2026-07-26/05-price-observation.yaml`) — obecný vzor, kdykoliv je potřeba datum/čas ve
výrazu indexu.

## Agregace jsou tabulky, ne materialized view

`agg.price_current` (PK `product_id, store_id, price_kind, currency`) a `agg.price_daily` (PK
navíc `day`, doplněno pro graf vývoje ceny — viz `2026-08-05/02-agg-price-daily.yaml`) se plní
přes `agg.recompute_queue`, ne `REFRESH MATERIALIZED VIEW`. `currency` přibyla do obou PK až
`2026-08-09/01-agg-currency.yaml` (docs/lokalizace.md, „Multi-měna") — bez ní by u příhraniční
prodejny s částí záznamů v CZK a částí v EUR vážený medián počítal z čísel ve dvou měnách.

Důvod: váhy záznamů se mění **zpětně** — klesne někomu reputace, odhalí se sybil klastr —
takže je potřeba cílený přepočet konkrétních buněk (`product_id, store_id`), ne přepočet
celé view. Při milionech observací by `REFRESH MATERIALIZED VIEW` bylo o řády dražší než
fronta + upsert nad změněnými buňkami. `agg.recompute_queue` zatím nezná `day` — přepočet
denní řady tedy vždy smaže a znovu spočítá celou historii buňky (`product_id, store_id`),
ne jen změněný den. Pro dnešní objemy v pořádku; až přepočet začne měřitelně trvat, signál
je přidat nullable `day` do fronty (`NULL` = přepočítat vše), ne to řešit preventivně teď.

Každá buňka se přepočítává ve vlastní transakci (`PriceAggregationService.processQueue`).
Položce, jejíž přepočet selže, se zvedne `attempts` a po `app.aggregation.queue-max-attempts`
se přestane brát — zůstane v tabulce s `processed_at IS NULL` jako stopa a denní úklid na ni
upozorní v logu na úrovni ERROR. Ve společné transakci by jediná vadná buňka zastavila agregaci
všem, protože se bere vždy čelo fronty. Vyřízené položky maže denní úklid po
`app.aggregation.queue-retention-days`.

Čtení grafu je vždy z `agg.*`, nikdy ze syrových `core.price_observation` — index-only
scan, jednotky milisekund i při statisících záznamů.

**Den v `agg.price_daily.day` = `core.day_utc(observed_at)`**, tatáž funkce jako u
`uq_price_observation_submitter_kind_per_day` (viz níže) — záměrně, aby „den" znamenal v celé
databázi jednu a tutéž věc. Důsledek: cena zapsaná po půlnoci UTC (např. 01:30 SELČ v létě)
spadne do předchozího dne podle SELČ. Pro graf je to kosmetika, ne chyba; kdyby se to
v budoucnu mělo přepnout na den podle pražského času, je to jedna nová `core.day_prague()`
IMMUTABLE funkce + re-enqueue všech buněk fronty (levná migrace, protože se nemění nic
jiného).

## `cube`/`earthdistance` místo PostGIS

`nearbyStores(lat, lon, radius)` potřebuje jen "najdi provozovny do N km", ne obecnou
geometrii. PostGIS je na to výrazně silnější nástroj, ale je pod GPLv2 — u projektu, který
si výslovně žádá jen svobodné licence bez rizika budoucího zpoplatnění, to zbytečné riziko.
`cube` + `earthdistance` jsou rozšíření pod licencí PostgreSQL (stejná jako jádro) a na
tento jeden dotaz plně stačí:

```sql
CREATE INDEX idx_store_geo ON core.store USING gist (ll_to_earth(lat, lon));
```

Pokud by v budoucnu přibyla potřeba složitější geometrie (polygony spádových oblastí
apod.), je to signál k přehodnocení, ne důvod sahat po PostGIS hned teď.

## Identita provozovny

Dřív vstupovaly obchody do appky jen dvěma cestami: `nearbyStores` (nutná poloha) nebo
seed. Kdo nechce sdílet polohu, nebo zapisuje ceny zpětně doma, potřebuje třetí cestu —
napsat název/město a obchod ručně dohledat nebo založit (`searchStores`, `createStore`,
`StoreService`). Hledání bere dotaz po slovech a každé musí být v názvu, městě nebo ulici,
v libovolném pořadí („Lidl Brno", „Brno, Vídeňská Lidl") — přes trigramový index nad jejich
spojením (`idx_store_search_trgm`), nejdelší slovo slouží jako předfiltr indexu. Od 2026-09 je čtvrtá: **nabídka provozoven z OpenStreetMap**
(`nearbyOsmStores`, `OverpassPoiService`), ze které si člověk jednu vybere a ta mu předvyplní
formulář. Vznikla proto, že katalog obchodů se záměrně nepředvyplňuje (`docs/nasazeni.md`),
takže první uživatel v dané lokalitě jinak narazil na prázdný výběr bez nápovědy, co dál.
Rozhodnutí za tím:

**`core.store.lat`/`lon` jsou nullable.** Obchod založený doma bez GPS musí jít uložit i bez
souřadnic — doplní je až geokódování (`geocodeAddress`, viz níže) nebo někdo, kdo u obchodu
fyzicky stojí. `StoreRepository.findNearby` proto explicitně filtruje `lat IS NOT NULL AND
lon IS NOT NULL` — GiST index nad `ll_to_earth(lat, lon)` řádky bez souřadnic sám nevyloučí
z plánu bez seq scanu.

**`core.norm_text(text)` — immutable normalizace pro hledání a unikátnost**
(`2026-08-06/01-text-normalization.yaml`): malá písmena, bez diakritiky, sjednocené mezery.
Používá se v `uq_store_identity` (**country** + název + město + ulice, tvrdá pojistka proti
duplicitám — klient si musí před uložením ověřit `searchStores`, tohle je až poslední obrana;
`country` přibyla do indexu až `2026-08-16/01-store-country.yaml` — do té doby dvě stejnojmenné
provozovny ve stejnojmenném městě ve dvou zemích kolidovaly, `docs/lokalizace.md`, „Country
selector v UI"), v
`uq_product_generic_name_scope` (druhové položky v rozsahu prodejce, viz níže a
`docs/reputace.md`) a v `pg_trgm` indexech pro podobnostní hledání. Past stejného druhu jako
`core.day_utc` u `date_trunc`
(„Past: `date_trunc` není IMMUTABLE" výš): **obě varianty `unaccent()` (jedno- i
dvouargumentová) jsou ve skutečnosti `STABLE`**, ne `IMMUTABLE`, přestože se dvouargumentová
varianta po síti běžně mylně vydává za immutable. Deklarovat obalovou funkci jako IMMUTABLE
navzdory tomu Postgres při prostém volání nerozporuje, ale při `CREATE INDEX` ji zkusí
inlinovat — a selže na „text search dictionary unaccent does not exist", protože se
`'unaccent'::regdictionary` musí dohledat podle `search_path` zrovna v kontextu inliningu, kde
`public` není k dispozici. Řešení v migraci: slovník i schéma rozšíření se vyhledají JEDNOU
za běhu migrace (`pg_ts_dict`/`pg_extension`) a jejich OID/jméno se natvrdo vloží do textu
definice funkce (`format(...) + EXECUTE`) — ve výsledném těle je pak jen numerický OID a plně
kvalifikované jméno, žádná identifikace závislá na `search_path`.

### Identita bezkódového zboží je lokální k prodejci

`core.product.catalog_scope` rozlišuje `GLOBAL` (GTIN/OFF), `CHAIN`, `STORE` a migrační
`LEGACY_GLOBAL`. U lokální druhové položky je právě jeden z `scope_chain_id`/`scope_store_id`
povinný a `chk_product_catalog_scope` hlídá všechny kombinace. Provozovna s řetězcem vždy
zakládá `CHAIN`, nezávislá provozovna `STORE`; unikátní index
`uq_product_generic_name_scope` brání duplicitě normalizovaného názvu a kategorie pouze ve
stejném rozsahu. Cena lokálního produktu se v jiné provozovně/řetězci odmítne i serverem —
klientský filtr není bezpečnostní hranice. Staré jednoznačné druhové produkty migrace přiřadí
podle jejich cen, nejednoznačné označí `LEGACY_GLOBAL` a zachová jen kvůli historii.

Varianty názvu jsou oddělené od kanonického produktu: `core.product_alias` má normalizovaně
unikátní `(product_id, name)`, stav `PENDING`/`ACTIVE` a trigramový index.
`core.product_alias_confirmation` dokládá potvrzení různými registrovanými uživateli; vzniká
výhradně spolu s úspěšným zápisem ceny a `UNIQUE (alias_id, user_id)` brání dvojímu hlasu.
Po prahu `app.catalog.alias-confirmations` (výchozí 2) se alias aktivuje pro všechny, předtím
jej ve výsledcích vidí jen jeho potvrzovatel. `user_id` potvrzení je po 180 dnech nebo při
smazání účtu nulováno, alias i jeho už získaný stav ale zůstávají komunitním údajem.

Moderátorské `mergeProducts(sourceId, targetId)` je transakční konsolidace dvou druhových
položek. Ověří rozsah cíle i jednotky cen (`ProductMergeUnits`, výjimka ze snapshotu
`net_content_base` výš), přesune observace, recenze, média, patche, kódy, aliasy,
označení z účtenek (`product_store_label`) i spárované řádky účtenek, vyřeší
unikátní kolize ve prospěch cíle, smaže staré agregáty a zařadí přepočet cílových buněk.
Zdroj zůstane jako `MERGED` s `merged_into_id`; přímé čtení starého ID vrátí kanonický cíl.
Původní název zdroje se aktivuje jako alias, takže sloučení nezhorší našeptávání.

**IČO (`core.store.ico`, `core.store.ico_verified_at`) je volitelný identifikátor
provozovatele** — pro podnikovou prodejnu zemědělského družstva nebo OSVČ, kde samotný název
nestačí k jednoznačné identifikaci. Validuje se jen tvar (8 číslic + kontrolní součet modulo
11, `IcoValidator`) — existenci firmy volitelně potvrdí `companyByIco` (ARES, veřejný
rejstřík ekonomických subjektů ČR). ARES **není ODbL data** (na rozdíl od OSM/OFF), nemusí se
tedy držet mimo `core.*`; ukládá se ale jen to, co uživatel skutečně potvrdí uložením obchodu,
ne celá odpověď ARES.

**Nabídka provozoven z OSM jde přes Overpass API, ne přes Nominatim** — Nominatimova usage
policy vyhledávání POI podle kategorie („systematic queries") výslovně zakazuje, Overpass je
na dotaz „co je v okruhu R" určený nástroj. `OverpassPoiService` je stavbou dvojče
`GeocodingService` (líný `RestClient`, sdílený throttle 1 dotaz/s, Caffeine cache, fail-soft),
s jedním rozdílem: **selhání se necachuje**. Prázdný výsledek uložený do cache by při hodinovém
výpadku Overpassu zamrzl na celé TTL a uživatelé by mezitím zakládali duplicity — proto se
výpadek hlásí jako `status = UNAVAILABLE`, odlišený od „v okolí opravdu nic není" (stejný vzor
jako `ProductLookupStatus.OFF_UNAVAILABLE` u skenování). Kandidáty, které appka ve svém
katalogu už má, vyřadí `OsmStoreCandidateFilter` (shoda `osm_ref`, nebo normalizovaná identita
jako v `uq_store_identity`) ještě před odesláním nabídky.

**Nabídka kolem adresy (`osmStoresAtAddress`, `OsmStoreLookupService.atAddress`)** slouží
zakládání obchodu z hlavičky účtenky — tu uživatel zpracovává doma, takže hledání kolem jeho
polohy by nenašlo nic. Server adresu nejdřív geokóduje (`GeocodingService.lookup`, první bod
Nominatimu) a kolem bodu hledá stejnou cestou jako `nearbyOsmStores`; známé obchody porovná
v zemi nalezeného bodu. Bez ulice se nehledá — Nominatim by vrátil střed obce a nabídka by
byla náhodné obchody z centra. Zemi posílá klient (zvolenou v appce, ne `auth.app_user.country`).
Výpadek geokodéru je taky `UNAVAILABLE` (`lookup` vrací prázdný `Optional`, ne prázdný seznam,
a výpadek necachuje — místo toho se Nominatim 30 s po výpadku vůbec nevolá, ať dotazy nečekají
ve frontě throttlu na další timeout), neznámá adresa `OK` s prázdným seznamem. Dotaz řetězí
Nominatim a Overpass, proto mu mobil dává vlastní read timeout 30 s
(`OSM_AT_ADDRESS_READ_TIMEOUT_S`) místo běžných 10 s. Kandidáty, jejichž název nebo značka sdílí
slovo s názvem z účtenky, posune nahoru `OsmStoreCandidateFilter.rankByName`; ostatní zůstávají,
protože účtenka často tiskne provozovatele („AHOLD Czech Republic"), ne značku („Albert").

**Geokódování (OpenStreetMap Nominatim, `geocodeAddress`, `GeocodingService`) jde vždy ze
serveru, nikdy z klienta** (`docs/soukromi.md` — jinak by šla Nominatimu přímo IP uživatele).
Nominatimova usage policy vyžaduje identifikovatelný `User-Agent` a nejvýš 1 dotaz/s —
`GeocodingService` obojí vynucuje. Do `core.store` se z odpovědi dostane jen lat/lon a
`osm_ref` **zvoleného** kandidáta s `geo_source = 'OSM'`, nic dalšího — žádný import POI,
žádná surová kopie odpovědi. Výpadek/timeout Nominatimu se projeví jako prázdný seznam
kandidátů se `status = UNAVAILABLE`, nikdy jako chyba: založení obchodu bez souřadnic musí
projít i tak.

Nominatim hledá jen v zadané zemi a neodpustí slovo „ulica"/„ul." v názvu ulice — v obou
případech vrátí prázdný seznam, ne nejbližší shodu. `GeocodingService.lookup` proto prázdný
výsledek zkusí **jednou** znovu: bez toho slova, a pošle-li klient `searchOtherCountries`, ve všech
podporovaných zemích. Klient ho posílá, jen když zemi neurčila účtenka, OSM ani uživatel a je to
pouhý předpoklad z Nastavení. Zemi nálezu (`GeocodeCandidate.country`) pak formulář převezme
a požádá o kontrolu, protože určuje měnu cen. Stejnou zemi dostanou i kandidáti
`osmStoresAtAddress` bez `addr:country`. Nález, který si uživatel nevyžádal (automatické hledání),
adresu nedoplňuje — text z OSM by se uložil jako `OWN`.

Nález v jiné než předpokládané zemi musí sedět i **regionem PSČ** (délka a první dvě číslice):
Nominatim neshodu PSČ tiše přejde a ke slovenskému „Smolník 210, 05566" vrátil slovinskou ulici
Smolnik (1355). Dům, který OSM vůbec nezná, má prázdné `candidates` a `GeocodeResult.areas` pak
nese **obec** — jen střed, na kterém klient otevře mapu. Poloha obchodu to není: neukládá se,
zemi formuláře nemění a `osmStoresAtAddress` ji nedostane. U předpokládané země se obec hledá
rovnou ve všech podporovaných zemích a přednost mají ty se shodným PSČ. Bod označený po
nenalezené adrese (i bod z vložených souřadnic) je `COMMUNITY` a zpětné hledání k němu doplní
jen prázdná pole, aby adresu z účtenky nepřepsal nejbližší dům, který OSM zná.

## Hodnocení kvality a text recenze — jeden záznam, ne dvě entity

`core.product_review` (`2026-08-05/01-product-quality-rating.yaml`,
`2026-08-30/01-quality-stars.yaml`, přejmenování a text `2026-09-01/02-rename-product-review.yaml`
a `2026-09-01/03-product-review-text.yaml`) nese hvězdičky POVINNĚ (`stars SMALLINT CHECK
(1–5)`, 5 nejlepší; sloupec se dřív jmenoval `grade` a škála byla obrácená jako školní známka,
viz `docs/reputace.md`) a text recenze VOLITELNĚ (`text TEXT`, max 1000 znaků přes CHECK,
`text_updated_at` — na rozdíl od `updated_at` se nehýbe při pouhé změně hvězdiček, takže z něj
klient pozná štítek „upraveno" u textu). Jeden záznam na dvojici `(product_id, user_id)`, ne dvě
tabulky — text bez hvězdiček nedává smysl a oddělená entita by znamenala dva zdroje pravdy pro
totéž hodnocení. Jedno hodnocení na uživatele a produkt vynucuje `UNIQUE (product_id, user_id)`
a backendový upsert (`ON CONFLICT ... DO UPDATE`, nedotýká se `text`/`text_updated_at`) —
opakované hodnocení hvězdičkami existující text nemaže.

`hidden_at` (skrytí po nahlášení, `RecordType.REVIEW` v `core.record_flag`) a partial index
`idx_product_review_listing (product_id, created_at DESC) WHERE text IS NOT NULL AND hidden_at
IS NULL` — výpis recenzí pod zbožím vždy filtruje přesně takhle.

Cena za tuhle jednoduchost: vazba `user_id` **se nepseudonymizuje** po 180 dnech jako
`price_observation.submitter_id` — bez trvalé vazby by nešlo vynutit „jedno hodnocení na
uživatele". Je to vědomé zhoršení proti běžnému pravidlu projektu, podrobně v
`docs/soukromi.md` (`ON DELETE CASCADE` při smazání účtu, `user_id` nikdy ven přes API, pozor
na `pg_dump` export výše) — **s jednou vědomou výjimkou**: autor recenze je od tohohle
rozšíření vidět na veřejném typu `ProductReview.authorPublicUid`/`authorName`, viz
`docs/soukromi.md`, „Podepsaná recenze".

Text recenze jde nahlásit stejným kanálem jako zboží/obchod/fotka (`flagRecord(recordType:
REVIEW, recordId: <core.product_review.id>)`) — nahlašuje se TEXT, ne autor ani hodnocení
samotné (`docs/reputace.md`, „žádné veřejné negativní hodnocení uživatelů"). Práh skrytí
(`app.moderation.review-flags-to-hide`) je mezi fotkou (nejnižší) a zbožím/obchodem.

## Uživatelská vrstva nad globálními daty

Do teď platilo: `createProduct`/`createStore` zapíšou řádek do `core.product`/`core.store`
a ten je hned společný pro všechny; upravit existující globální záznam nešlo vůbec. Cílem
`2026-08-06/04-user-layer.yaml` je oddělit **globální ověřená data** (výchozí, co vidí
každý) od **uživatelské vrstvy** (co k nim ten který člověk doplnil nebo opravil), aniž by
úprava jednoho uživatele rozbila data ostatním.

**Úprava jde do vedlejší "patch" tabulky (`core.product_user_edit`, `core.store_user_edit`),
ne do kopie globálního řádku.** PK `(product_id, user_id)` resp. `(store_id, user_id)`,
sloupce jsou nullable zrcadla editovatelných polí — `NULL` znamená "nezměněno". Kopie celého
řádku byla zavržená hned ze dvou důvodů: produkt/obchod by měl dvě `id`, což by rozbilo
`uq_product_code_code_type_chain` (stejný EAN na dvou produktech) i agregaci
`agg.price_current` (`price_observation.product_id` by ukazoval na originál, ne na kopii, a
cena zapsaná uživatelem k jeho kopii by se v agregátu nikdy neobjevila). Jedno `id` po celou
dobu životnosti záznamu je přesně to, co tenhle problém obchází.

**Název zboží je z tohohle pravidla částečná výjimka — doplnění chybějícího jazyka jde
GLOBÁLNĚ, ne do patche** (`2026-09-05/02-product-name-i18n.yaml`, `ProductNameWriter`).
Zdůvodnění: patch vyjadřuje NESOUHLAS s existující hodnotou, kdežto název v jazyce, který
zboží zatím nemá vůbec, žádnou existující hodnotu nepřepisuje — je to zaplnění díry, tedy
totéž co založení záznamu. Kdyby šel do patche, viděl by český překlad německého názvu
z OFF navždycky jen ten, kdo ho napsal, a každý další česky mluvící uživatel by narazil na
tutéž němčinu. **Změna už existujícího názvu do patche jde dál** — tam nesouhlas je.
Rozdělení tabulek: primární název v `core.product.name` + `name_lang`, překlady
v `core.product_name (product_id, lang, name)`, osobní patch v `core.product_user_edit.name`
+ `name_lang` (jeden uživatel = jeden jazyk). Pořadí při čtení a fallback napříč jazyky jsou
v `docs/lokalizace.md`, „Název zboží po jazycích".

**EAN z účtenky je druhá výjimka stejného druhu.** Když uživatel potvrdí řádek účtenky
s EAN a zboží žádný GTIN nemá, zapíše se kód globálně do `core.product_code`
(`ReceiptReviewService.learnCode`). Zboží, které už EAN má, se nemění. Omylem spárovaný
řádek by jinak přilepil cizí kód ke zboží pro všechny a víc EAN u jednoho zboží (jiné balení)
je věc moderace. Bezkódová položka (`is_generic`) EAN nedostane nikdy. Zapisuje se jen
`GtinNormalization.isGlobalGtin`: platná kontrolní číslice GS1 a žádný omezený oběh (prefix
2x u etiket váhového zboží, 02/04, kupóny 98/99). OCR v čárových kódech běžně splete jednu
číslici a etiketa z vah v obchodě nese cenu, ne zboží. EAN, který už patří jinému zboží,
se tiše přeskočí (`ON CONFLICT DO NOTHING`), potvrzení ceny tím nespadne.

**`cleared_fields TEXT[]`** na obou patch tabulkách odlišuje "pole nezměněno" (`NULL` ve
sloupci) od "uživatel volitelné pole vědomě vymazal" (např. odstranění chybně zadaného IČO)
— bez něj by šlo pole jen přepsat, nikdy smazat, protože `NULL` už má jiný význam.

Že to není teoretická jemnost, ukázala gramáž: přepnutí balení na kusové zboží posílalo
`net_content_value: NULL`, server to přečetl jako "nezměněno", sáhl po uložené hodnotě a
`NetContentCalculator` ji u `COUNT` vzal rovnou jako počet — z 250 g vzniklo balení o 250
kusech. Gramáž má proto `clearNetContent` v `UpdateProductInput` a `"netContent"`
v `cleared_fields`, po vzoru `clearBrand`/`clearPiecesInPack`. Zvláštnost oproti ostatním
mazaným polím: `net_content_base` je `NOT NULL`, takže se neuvolňuje — dopadne na `1`, tedy
na "cena je za balení".

Že `unit_base = COUNT` a "gramáž nevyplněná" jsou totéž, je dnes vidět i v UI: formulář se od
2026-09 na základní jednotku neptá vlastní otázkou, odvozuje ji z vybrané jednotky gramáže
(`unitBaseForUom` na obou klientech) a prázdná volba znamená právě `COUNT`. `net_content_uom =
PCS` tak z formuláře nikdy nepřijde s hodnotou — kusová gramáž existuje jen v datovém modelu,
pro případný import; počet kusů v balení je vlastní sloupec `pieces_in_pack`.
`is_variable_weight` je na téže ose ještě o krok dál: `NetContentCalculator` u něj vrací `1`
ještě před kontrolou jednotky, takže gramáž váhového zboží se nikam nepromítne a formulář ji
neukazuje. Za kg / za l / za kus se cena označuje až u observace (`QuantityBasis`), ne
u produktu.

**Tři nové sloupce na `core.product`/`core.store`** připravují budoucí konsolidační job (jeho
vyhodnocovací pravidlo zatím není známé, proto se zatím nepíše, jen datový model pro něj):

| Sloupec | Význam |
|---|---|
| `verified_at` | Job uznal záznam za globální/ověřený. `NULL` ⇒ klient zobrazí štítek "neověřeno" — dnes tedy úplně všechno kromě seedu, to je očekávaný stav, ne chyba. |
| `processed_at` | Job se na patch/záznam podíval. Zpracováno ≠ uznáno za globální — odlišné od `verified_at`. Každá další úprava patche `processed_at` vynuluje (`CatalogEditService`), protože dřívější zpracování se týkalo starého obsahu. |
| `hidden_at` | Skryto po nahlášení (`core.record_flag`, viz `docs/reputace.md`), čeká na přezkum. Vidí ho jen autor. |

Index `(processed_at) WHERE processed_at IS NULL` na obou patch tabulkách je fronta, kterou
bude konsolidační job odebírat — existuje už teď, i když job ještě neběží.

**Překryv (patch nad globálem) se skládá čtením, nikdy zápisem do spravované entity.** Kdyby
se hodnoty z patche nasypaly do JPA entity `Product`/`Store` uvnitř transakce, Hibernate by
je při flushi propsal zpátky do globálního řádku — přesně to, čemu se celý návrh vyhýbá.
Řešení backendu (`ProductOverlayService`, `StoreOverlayService`) je vracet **detached kopii**
entity (`entity.toBuilder().pole(patchováHodnota).build()`) — takový objekt nikdy neprošel
`EntityManager.find()`, Hibernate ho tedy nesleduje a nemá jak zapsat zpátky, i kdyby se o to
někdo pokusil. Efekt je stejný jako u typované read-only projekce, jen bez nutnosti
zdvojovat GraphQL typ zvlášť pro "s překryvem" a "bez překryvu" — CLAUDE.md požaduje pro
podobné případy "autorizaci jako predikát v dotazu, ne filtr v resolveru"; tady je to
"překryv v service vrstvě čtení, nikdy mutace spravované entity", stejný princip jinou
cestou.

**Výjimka z pravidla výš: `core.store.country`.** Na rozdíl od zbytku téhle vrstvy má country
tvrdý dopad na měnu zápisu (`CurrencyResolver.forStore`) a validaci IČO/NIP pro VŠECHNY
uživatele, ne jen na to, jak provozovnu vidí autor patche — kdyby šla přes `store_user_edit`
jako ostatní pole, autor by ve svém vlastním pohledu viděl opravenou zemi, ale
`submitObservation` (čte spravovanou entitu přímo, ne přes overlay) by dál ukládal ceny ve
staré měně, a všem ostatním by se obchod dál tvářil jako z jiné země. `CatalogEditService.
updateStore` proto `country` zapisuje rovnou do spravované entity `core.store`
(`store.setCountry(...)`, `storeRepository.save(store)`), gatováno `TrustLevelService.
isTrusted` — jediné pole v `updateStore`, které mutuje spravovanou entitu uvnitř transakce.
`store_user_edit.country` byl zrušen (`docs/lokalizace.md`, „Country selector v UI"), aby
zůstal jen jeden způsob, jak se country vůbec dá změnit.

**Viditelnost pod prahem důvěry** (práh je popsaný v `docs/reputace.md`) řeší stejný predikát
všude, kde se vrací produkt/obchod: `status = 'ACTIVE' OR created_by_user_id = viewerId`.
Hledání (`ProductSearchRepositoryImpl`) skládá kandidáty ve čtyřvětvém CTE `candidate`
(UNION, ne jeden OR přes čtyři tabulky) — název zboží (`idx_product_name_norm_fts`, nad
`to_tsvector('simple', core.norm_text(name))`), uživatelský patch názvu (`core.product_user_edit
.name`, malý LEFT JOIN jen pro jednoho viewera), kategorie (podstrom podle `core.category.path`,
`idx_product_category_status`) a čárový kód (`core.product_code`, jen GTIN). Stejný důvod jako
u původní dvouvětvé fulltextové podmínky: `to_tsvector('simple', COALESCE(e.name, p.name))` by
obešel index a vynutil seq scan; víc nezávislých větví umožňuje planneru použít index každé
zvlášť. Viditelnost i explicitní filtr `categoryId` se aplikují AŽ na sjednocené kandidáty
(CTE `matched`), ne opakovaně v každé větvi. Skryté (`hidden_at`) záznamy z hledání zmizí úplně,
i autorovi — přímý dotaz `product(id)`/`productByCode` je autorovi pořád ukáže, s příznakem.

**Čtecí cesta k vlastní uživatelské vrstvě** — GraphQL `myProducts`/`myStores`/
`myObservations`/`myEdits` (`MyContributionsGraphQlController`/`MyContributionsService`,
vyžadují přihlášení) vrátí přihlášenému vlastní založené zboží/obchody, vlastní zapsané ceny
a vlastní patche (`core.product_user_edit`/`core.store_user_edit`) nad cizími záznamy —
poslední jmenované se ve výpisu vždy označí `PublicationState.PENDING_MERGE`, protože
konsolidační job (viz výš) zatím neběží. `myProducts`/`myStores` k tomu dopočítají i konkrétní
`confirmationsReceived`/`confirmationsRequired` (viz `docs/reputace.md`, "Práh důvěry pro
zveřejnění nového záznamu") — bez toho by uživatel viděl jen "čeká na potvrzení" bez čísel.
Sloučené zboží/obchod (status `MERGED`, nejčastěji zboží z účtenky po dopárování) má
`PublicationState.MERGED`, ne `PUBLIC` — data žijí u cíle a `product(id)` vrací rovnou cíl.
Starší mobilní klient neznámý stav ukáže jako „Zveřejněno". Text u čekajícího zboží rozlišuje
klient podle `isGeneric`: zboží s kódem najdou ostatní skenem, bezkódové jen v nabídce obchodu
při zápisu ceny (`productSuggestions`).

## Fotky zboží a provozoven

`core.media` (`2026-08-08/01-media.yaml`) nese jen metadata jedné fotky — binární obsah
(originál i náhled) leží MIMO databázi, na disku pod `app.media.root`
(`MediaStorage`/`LocalFileSystemMediaStorage`, rozhraní kvůli pozdější výměně za S3/MinIO).
Důvod je stejný jako u oddělení `off`/`osm` výš, jen obráceně: tady nejde o cizí licenci, ale
o to, že by tisíce binárních souborů v Postgresu zbytečně nafoukly `pg_dump --schema=core
--schema=agg` (čistý export vlastních dat, viz „Oddělení schémat" výš) — ten zůstává malý,
zálohu adresáře s fotkami řeší nezávislý mechanismus (rsync/snapshot disku), ne `pg_dump`.

**`record_type`/`record_id` je stejný polymorfní vzor bez FK jako `core.record_flag`** —
`core.media.record_type` nese jen `PRODUCT`/`STORE` (čí je fotka), `RecordType` v GraphQL má
navíc `PHOTO` pro `flagRecord` (nahlašovaný typ je jiná osa než "čí je fotka"). Cizí klíč na
dvě různé tabulky najednou v Postgresu nejde, stejná úvaha jako u nahlášení.

**Fotky se nahrávají výhradně na existující záznam** (žádné osiřelé uploady) přes REST
`POST /api/media/{recordType}/{recordId}` — GraphQL zůstává pro metadata (`Photo` typ,
`Product.photos`/`Store.photos` přes `@BatchMapping`, `updatePhoto`/`deletePhoto`), protože
multipart upload (`graphql-multipart-request-spec`) Spring for GraphQL nepodporuje. Binárky se
čtou přes `GET /api/media/{id}`/`{id}/thumb`, veřejně, s dlouhým `Cache-Control` (obsah pod
daným id se nikdy nemění, jen jeho existence).

**`core.media.photo_kind` (`2026-08-29/01-media-photo-kind.yaml`) je nezávislá osa od
`record_type`** — ten říká čí je fotka (`PRODUCT`/`STORE`), `photo_kind` co na ní je
(`ITEM`/`LABEL`/`OTHER`, default `OTHER`). Přidáno rovnou při zavedení slotů na fotky ve
formuláři nového zboží, ne až dodatečně — `docs/ai.md` u `f_evid` varuje přesně před opačným
postupem: druh musí schéma nést od začátku, jinak se pozdější rozlišení dopisuje migrací navíc.
`ITEM`, ne `PRODUCT` — to už znamená totéž na ose `record_type`, dvojice `record_type='STORE',
photo_kind='PRODUCT'` by byla matoucí. `LABEL` je zamýšlený budoucí vstup pro čtení
složení/textu z etikety (`docs/ai.md`); fotky provozoven a avatar druh nerozlišují, zůstávají na
`OTHER`.

**Formulář nového zboží nabízí dva sloty na fotku (zboží/etiketa), oba nepovinné** — appka
soubor jen podrží v paměti (`File`/`Uri`) a nahraje ho AŽ po úspěšném `createProduct`/
`createProductFromOff`, přes stejný `POST /api/media/PRODUCT/{id}` s parametrem `kind`. Pravidlo
„výhradně na existující záznam" výš tím není porušené — sloty nejsou samostatný upload cíl,
jen odloží existující tok o jeden krok. Selhání uploadu nezruší založené zboží (produkt v tu
chvíli už existuje); appka jen upozorní, fotku jde doplnit později z detailu.

**`core.media.lang` (`2026-09-05/03-media-lang.yaml`) je jazyk obalu/etikety na fotce**,
`NULL` = neurčeno. U `LABEL` je to podstata věci — je to fotka TEXTU složení, takže bez jazyka
nejde vybrat ta, které čtenář rozumí, a budoucí čtení složení (`docs/ai.md`) by nevědělo, co
čte. Klient jazyk posílá explicitně (`POST /api/media/...?lang=`), bez něj se u fotek zboží
doplní jazyk requestu jako nejlepší dostupný odhad a autor ho může opravit přes `updatePhoto`.
Existující řádky zůstaly `NULL` — zpětně se odvodit nedá — a `NULL` se při čtení chová jako
univerzální varianta, ne jako chyba. Fotky provozoven a avatary jazyk nenesou, stejně jako
nenesou `photo_kind`. Detail zboží řadí fotky v jazyce klienta dopředu, cizojazyčné za ně;
nic se neskrývá (cizojazyčná etiketa je pořád lepší než žádná).

**Skrytí po nahlášení má stejnou sémantiku jako `core.product.hidden_at`/`core.store.hidden_at`**
— vidí ji dál jen autor. Práh je ale jiný a mnohem nižší (`app.moderation.photo-flags-to-hide`,
výchozí 1) — zdůvodnění patří do `docs/reputace.md`.

**Obrázky z Open Food Facts (`off.*`) se do `core.media` nikdy nekopírují** — jsou pod CC-BY-SA
stejně jako zbytek OFF dat, platí pro ně přesně to pravidlo oddělení schémat, které je popsané
na začátku tohohle dokumentu. Případné zobrazení OFF fotky by šlo výhradně odkazem přes
`Product.externalLinks`, ne uložením do `core.media`. Od `2026-09-05/01-off-product-i18n.yaml`
drží `off.product_image (gtin, kind, lang, url, small_url)` vybrané OFF fotky po druhu
(`FRONT`/`INGREDIENTS`, protějšek našeho `ITEM`/`LABEL`) a po jazyku obalu — pořád jen URL,
nikdy binárku, a pořád v `off.*`.

## Profil uživatele a viditelnost

Podrobné odůvodnění (šifrování, žádná spoluúčast na "žádné veřejné negativní hodnocení",
tok změny e-mailu) je v `docs/soukromi.md`, „Profil uživatele a viditelnost" — tady jen
datový tvar. `auth.user_profile` (`2026-08-12/01-user-profile.yaml`) je 1:1 s `app_user`,
ale VE VLASTNÍ tabulce, aby `app_user` zůstal "identita bez osobních údajů" (viz
`docs/soukromi.md`) a smazání profilu bylo jeden `DELETE`/`CASCADE`. Sloupce
`first_name_enc`/`last_name_enc`/`phone_enc`/`contact_email_enc` jsou `BYTEA`, ne `VARCHAR`
— šifrovaná hodnota nemá smysluplnou textovou délku ani se nedá `LIKE`-filtrovat, což je
zamýšlené (appka nikdy nehledá uživatele podle jména).

`auth.user_profile_field_visibility` je matice `(user_id, field, audience)` s kompozitním
primárním klíčem — **existence řádku** znamená "tohle pole vidí tohle publikum", ne boolean
sloupec na pole. Nevýhoda (o řád víc řádků než sloupců) se vyplatí tím, že přidání dalšího
pole do budoucna je jen nová hodnota v `CHECK`, ne migrace schématu přidávající sloupec ke
každému budoucímu poli.

**Avatar jde přes `core.media` s `RecordType.USER`** (rozšíření `chk_media_record_type` ve
stejném changelogu) — `record_id` je `app_user.id`, ne nějaké nové ID. Odkaz zpátky
(`user_profile.avatar_media_id`) je bez FK, stejně jako `media`→`product`/`store` výš —
schémata `auth`/`core` se mezi sebou cizím klíčem nekříží nikde v projektu. Na rozdíl od
zboží/obchodu je avatar nejvýš jeden na uživatele: druhý upload STARÝ smaže (soubor
i řádek), nepřidává frontu jako `PhotoGallery`.

**`RecordType.USER` je jen pro `core.media`, ne pro `core.record_flag`** — GraphQL `enum
RecordType` (pro `flagRecord`) proto `USER` vůbec neobsahuje, jen Java/Kotlin enum. Avatar se
nenahlašuje stejným kanálem jako fotka zboží/obchodu (`docs/reputace.md`, "žádné veřejné
negativní hodnocení uživatelů" — nahlašování cizího avataru by tomu odporovalo).

## Zpětná vazba

Soukromá vlákna mezi přihlášeným uživatelem a správcem (`2026-12-20/01-feedback-threads.yaml`).
Nahradila jednosměrný anonymní formulář `core.feedback` (2026-08 až 2026-12), který kvůli
anonymnímu odesílání potřeboval kontaktní e-mail, proof-of-work, spam skóre a limit podle IP.
Vlákna jsou **jen pro přihlášené**, takže nic z toho už není potřeba. Migrace převedla hlášení
přihlášených na vlákna (jedna zpráva od uživatele) a anonymní zahodila spolu s tabulkou.

- `core.feedback_thread` — `user_id` (FK, **ON DELETE CASCADE**: smazání účtu smaže vlákna),
  `type` (`BUG/IDEA/QUESTION/PRAISE`), `subject`, `status` (`NEW/READ/ANSWERED/RESOLVED/CLOSED`),
  `tech_info` JSONB (jen `appVersion`/`platform`/`os`/`locale`, jen se souhlasem — platformu
  doplní server z `X-Client-Kind`), `last_activity_at` (řazení), `user_last_read_at`
  a `admin_last_read_at` (nepřečtené = zprávy druhé strany novější než tohle), `closed_at`
  (CHECK: vyplněné právě u `CLOSED`, odtud běží retence).
- `core.feedback_message` — `author_kind` (`USER/ADMIN`; konkrétní účet správce se neukládá,
  uživateli odpovídá „správce"), `internal` (interní poznámka, smí jen `ADMIN`, uživateli se
  nikdy nevrací), `body` (CHECK 1–2000 znaků), `hidden_at` (moderace — uživateli se nevrací),
  `digested_at` (zpráva uživatele už byla v souhrnném e-mailu správci; migrace
  `2026-12-20/03-feedback-digest-mark.yaml`). Souhrn značí jen commitnuté zprávy a při
  neúspěšném odeslání značku vrátí — okno podle `created_at` by zprávu commitnutou až po
  dotazu navždy vynechalo.
- `core.feedback_block` — `user_id` PK, `reason`, `blocked_until` (NULL = bez konce). Blokuje
  jen zpětnou vazbu, ne účet. `id` (UNIQUE, migrace `2026-12-20/02-feedback-block-id.yaml`) je
  neprůhledné id blokace pro správce: přehled `adminFeedbackBlocks` a zrušení
  `removeFeedbackBlock` fungují i po smazání posledního vlákna autora (jinak by trvalá blokace
  nešla zrušit).
- `core.feedback_rating` — 👍/👎 z nenápadné výzvy, volitelný komentář, `client_kind`,
  `app_version`. **Záměrně bez `user_id`**.
- `auth.app_user.is_admin` — správce zpětné vazby, oddělený od `is_moderator` (soukromé zprávy
  nemá vidět každý moderátor obsahu).

Stavy: nové vlákno je `NEW`; otevření správcem `NEW → READ`; odpověď správce `ANSWERED`;
odpověď uživatele vrací vlákno do `NEW` (i z `RESOLVED`), aby ho správce viděl jako nepřečtené.
`RESOLVED`/`CLOSED` nastavuje jen správce; do `CLOSED` už nikdo nepíše.

Do čistého exportu nepatří žádná z tabulek `core.feedback*` (pravidlo 3 v „Oddělení
schémat kvůli ODbL") — soukromá konverzace, ne komunitní data. GDPR export (`AccountService.exportData`)
naopak autorovi vrací jeho vlákna tak, jak je vidí v appce (bez interních poznámek a skrytých
zpráv).

Autorizace je v kontrolerech (`FeedbackGraphQlController` — `requireLoggedIn`,
`FeedbackAdminGraphQlController` — `requireAdmin` čte `is_admin` z DB). Uživatelská cesta
hledá vlákno vždy `findByIdAndUserId`, takže cizí vlákno je `FEEDBACK_NOT_FOUND`, ne 403 —
API neprozradí ani to, že id existuje. Blokace jde přes id vlákna, zrušení přes id vlákna nebo
vlastní id blokace — API nikdy nepotřebuje id uživatele. Pokryto `FeedbackThreadIntegrationTest`.

Limity (`app.feedback.*`, `FeedbackRateLimiter`, jen v paměti a jen na uživatele): 5 nových
vláken a 30 zpráv denně, hodnocení 3 denně na uživatele a 60 za hodinu dohromady pro
nepřihlášené. Retence: `FeedbackRetentionService` denně maže vlákna uzavřená déle než
`retention-closed` (365 dní) a prošlé blokace.

### Výhled: veřejná nástěnka nápadů

Neimplementováno, model s ní počítá takto: vlastní tabulka `core.idea` (text přepsaný
správcem, hlasy v `core.idea_vote` po vzoru `product_merge_vote`) s nullable `source_thread_id`
→ `core.feedback_thread` `ON DELETE SET NULL`. Soukromé vlákno zůstane soukromé a ven půjde
jen anonymizovaná kopie, kterou správce vědomě zveřejní. Smazání vlákna nápad nesmaže, jen
přeruší vazbu. Viz `docs/rozvoj.md`.

## Účtenky

Návrh a odůvodnění: `docs/rozvoj.md`, „Načtení celé účtenky" a „Mapování obchodního označení
zboží na katalogovou položku"; soukromí: `docs/soukromi.md`, „Účtenky"; worker a prahy:
`docs/ai.md`. Migrace `2026-09-30/`.

- **`core.receipt`** — jedna naskenovaná účtenka, vlastník `owner_user_id` (`ON DELETE
  CASCADE`, výjimka z pseudonymizace, `docs/soukromi.md`). Dvě nezávislé osy stavu:
  `processing_status` (`QUEUED` → `PROCESSING` → `PROCESSED`/`NOT_A_RECEIPT`/`UNREADABLE`/
  `FAILED` — co udělal stroj) a `review_status` (`PENDING`/`IN_PROGRESS`/`DONE` — kam došel
  uživatel s párováním). Vytěžená hlavička je syrový text (`store_name_raw`,
  `store_address_raw`, `store_ico_raw`) + `purchased_at` (datum A čas nákupu, stává se
  `observed_at` všech cen z účtenky) + `total_amount`/`currency`; `store_id` je obchod, který
  uživatel potvrdil, `suggested_store_id` jen návrh serveru — počítá se při rozpoznání
  a znovu, když vlastník potvrdí obchod u jiné své účtenky (`docs/ai.md`, „Návrh obchodu").
  `store_confirmed_at` je čas posledního potvrzení obchodu (`chk_receipt_store_confirmed_at`:
  vyplněný, kdykoli je `store_id`) — u stejné hlavičky z víc účtenek rozhoduje návrh poslední
  potvrzení, ne poslední nahrání (migrace `2026-11-07/`).
  `store_country_raw` a `printed_currency` (migrace `2026-12-26/`) jsou jen údaje doložené
  tiskem, `NULL` = účtenka je neprozradila. Jsou oddělené od `currency`, která může být odhad:
  podle nich se vyřazují obchody z jiné země a zakazuje zápis cen v jiné měně, než je na papíře
  (`docs/lokalizace.md`, „Multi-měna").
  `loyalty_card_used` (nullable, migrace `2026-11-08/`) je zaškrtnutí „Nakoupeno s věrnostní
  kartou" — určuje druh ceny po slevě při potvrzení řádku
  (`ReceiptReviewService.discountKind`): `TRUE` → `CLUB_CARD`, `FALSE` → `PROMO`, `NULL` →
  odhad workeru (`price_kind_guess`, klubová jen výslovně). `CLEARANCE` zůstává vždy. Má
  přednost před odhadem, protože třeba Billa tiskne slevu jen jako „SLEVA -35,00" bez slova
  klub/karta. Změna platí jen pro řádky, které se teprve potvrdí — zapsané ceny se
  nepřepisují. GraphQL `ReceiptLine.discountPriceKind` vrací, jakou cenu by potvrzení
  zapsalo, ať to klient nemusí počítat sám.
  `consent_version`/`archive_consent` — viz soukromí.
  `seen_at` řídí notifikaci/odznak (novinka = návrh od jiných lidí, vlastní úprava ne),
  `images_deleted_at` retenci obrázků. `client_upload_id` je klíč idempotence nahrání
  (unikátní na vlastníka): mobil po ztracené odpovědi upload opakuje se stejným klíčem
  a server vrátí už uloženou účtenku místo druhé identické.
  `origin` `PHOTO`/`ELECTRONIC` (migrace `2026-12-31/`): elektronickou přečetl klient
  (`ElectronicReceiptService`, `docs/soukromi.md`, „Elektronická účtenka"). Vzniká rovnou
  `PROCESSED` bez `ai.receipt_job`, bez obrázků a s `consent_version = NULL`; `sum_status`
  počítá server z odeslaných řádků, bez celkové částky je `UNKNOWN`.
- **E-shop je jeden obchod s městem „Online"** (`Rohlík.cz`), bez adresy a souřadnic. Město je
  povinné a sídlo firmy by ceny zařadilo do filtru Praha a na mapu. Návrh obchodu z účtenky mu
  u řetězce typu `ONLINE` stačí podle IČO, adresu nemá z čeho porovnat.
- **`core.receipt_image`** — části jedné účtenky v pořadí `seq`. Soubor je v `MediaStorage`
  pod `receipts/`, **ne** v `core.media` (ta je veřejná a dlouze cachovaná).
- **`core.receipt_line`** — řádek účtenky: `label_raw` přesně jak ho obchod tiskne,
  `label_norm` (`core.norm_label` — interpunkce na mezery, pak `core.norm_text`), volitelný
  `internal_code`, `label_display` (čitelný název od workeru — jen pro zobrazení, hledání
  a předvyplnění, mapování se učí podle `label_raw`; `label_display_source` `DICT`/`RULES`/`AI`;
  u spárovaného řádku klient místo něj ukáže název zboží, `docs/ai.md`, „Známé označení"),
  `net_content_hint_value` + `net_content_hint_uom` (vodítko gramáže z označení pro odhad,
  nikdy hodnota zboží; obojí, nebo nic), `quantity` + `quantity_unit`
  (`PCS`/`KG`/`L`), `unit_price`, `line_total`, `discount_amount` (sleva z vlastního řádku
  pod položkou, worker ji připojí). Stav párování `status`: `UNMATCHED` (nic),
  `SUGGESTED` (server našel zboží přes kód nebo známé označení — v UI předem zaškrtnuté;
  nebo jen odhad podle podobnosti názvu, `match_source = FUZZY` — ten klient předem
  nezaškrtává, `docs/rozvoj.md`, krok 3a; nebo EAN, který zná jen Open Food Facts,
  `match_source = OFF` — jediný `SUGGESTED` **bez** `product_id`, zboží se nad OFF snapshotem
  založí až potvrzením řádku, ať se katalog neplní zbožím z nepotvrzených účtenek; výjimku
  nese `chk_receipt_line_product`),
  `MATCHED` (uživatel potvrdil, `observation_id` ukazuje na vzniklou cenu; řádek zveřejněný bez
  spárování má `match_source = RECEIPT_ITEM` a zboží je „zboží z účtenky", viz níž — po 180 dnech ho
  pseudonymizace maže, `docs/soukromi.md`), `IGNORED` (uživatel párovat nechce).
  `skip_reason` nese, proč potvrzený řádek cenu nezapsal (typicky `DUPLICATE_SAME_DAY` —
  kolize s `uq_price_observation_submitter_kind_per_day` nesmí shodit celou účtenku, na rozdíl
  od `submitObservations`; druh ceny zapsaný týž den se z řádku vynechá a duplicita platí, až
  když nezbude žádný). Zamčený je řádek s `observation_id`, nebo `MATCHED` bez
  `skip_reason` (`ReceiptLine.isConfirmed`).
  **`unit_price` u váhového zboží je cena za kg/l, nikdy zaplacená částka** — ta je
  v `line_total`, zápis ceny bere `unit_price` s `quantityBasis = PER_KG`/`PER_L`.
- **Zboží z účtenky** (migrace `2026-11-05/`, pravidla `docs/reputace.md`, „Zboží z účtenky") —
  `core.product.created_via = 'RECEIPT'` u bezkódové druhové položky, kterou založilo zveřejnění
  nespárovaného řádku (`ReceiptReviewService.receiptItemFor` → `ProductCatalogService
  .receiptItem`); u řádku s platným EAN, který nezná katalog ani OFF, je to globální zboží s tím
  kódem v `core.product_code` (`is_generic = false`), jako po skenu. Žádná nová tabulka zboží: název je čitelný název řádku, kategorie
  z `NewProductDefaultsService`, jinak záchytná `nezarazeno` („Nezařazeno"), gramáž jen jako
  úplná dvojice z tisku. `core.receipt.sum_status` (`MATCH`/`MISMATCH`/`UNKNOWN`)
  + `computed_total` je kontrolní součet workeru z `extraction` (`ReceiptWorkerService.sumCheck`)
  — řídí jen předvýběr řádků v klientovi. `core.product_merge_vote` jsou hlasy pro dopárování
  (`UNIQUE (source_product_id, user_id)`, `user_id` se po 180 dnech nuluje);
  `moved_observation_ids`/`moved_line_ids` drží, co hlas přesunul, ať změna hlasu vezme data
  s sebou. `core.receipt_line.rejected_product_id`/`code_rejected` je návrh, který vlastník
  zrušil (`unmatchLine`) — zveřejnění, učení označení (`suggestUnmatched`) ani nové rozpoznání
  ho nevrátí; při sloučení zboží přejde odmítnutí na cíl.
- **`core.product_store_label`** + **`core.product_store_label_confirmation`** — „Názvy na
  účtenkách": označení obchodu → katalogové zboží. Rozsah právě jeden z `chain_id`/`store_id`
  (řetězec tiskne stejné zkratky ve všech provozovnách, nezávislý obchod vlastní), unikátnost
  `(label_norm, COALESCE(chain_id,0), COALESCE(store_id,0))` — směr označení → zboží, jedno
  označení v rozsahu míří nejvýš na jedno zboží. `PENDING` → `ACTIVE` po
  `app.receipt.label-confirmations` potvrzeních různých uživatelů, vzniká jen s úspěšným zápisem
  ceny z řádku účtenky (vzor `product_alias`), `user_id` potvrzení se po 180 dnech nuluje.
  `last_seen_at` odliší mrtvé mapování (řetězec zboží přejmenoval) od živého. `source`
  `USER`/`OPERATOR`: mapování od provozovatele (`tools/uctenky/curate.py`) vzniká rovnou
  `ACTIVE` bez potvrzení řádku a přepsat jde jen výslovně (`docs/rozvoj.md`). Do veřejného
  našeptávače názvů zboží **nepatří** — zkratky typu `TUK.ROHLIK` nikdo nepíše do hledání.
- **`core.price_observation.evidence_kind`** (`NONE`/`PRICE_TAG_PHOTO`/`RECEIPT_OCR`/`RECEIPT_CLIENT`) — druhá
  osa vedle `source` (`docs/rozvoj.md`, „Zdroj ceny"). Nastavuje výhradně server podle
  skutečně připojeného artefaktu (`receipt_line_id` → řádek zpracované účtenky), nikdy klient
  v inputu. `RECEIPT_CLIENT` = elektronická účtenka přečtená klientem: server ji nemá čím ověřit,
  takže nesmí dostat násobič `RECEIPT_OCR`. Do `weightFor()` zatím nevstupuje (`f_evid` je cílový stav, `docs/reputace.md`).
- **`core.price_observation.client_submission_id`** (UUID, nullable) — náhodné id JEDNOHO
  odeslání `submitObservations`, které klient vygeneruje před prvním pokusem a při opakování
  pošle znovu (mobilní fronta po ztracené odpovědi). `PriceObservationService.submit` pak vrátí
  už zapsané řádky místo nových — anonymní zápis jinak žádnou pojistku proti zdvojení nemá
  (`uq_price_observation_submitter_kind_per_day` je parciální na `submitter_id IS NOT NULL`).
  `uq_price_observation_client_submission (client_submission_id, price_kind)`, protože jedna
  dávka nese víc druhů ceny se stejným id. Web ani účtenka ho neposílají. Index je jen
  pojistka: souběžná opakování téže dávky řadí za sebe transakční advisory zámek nad id
  (`PriceObservationRepository.lockForSubmit`), takže druhé vidí zapsané první a dostane ho
  zpátky, místo aby spadlo na indexu.
- **`ai.receipt_job`** — fronta pro pull worker (`docs/ai.md`) s leasem (`lease_until`,
  `attempts`, `FOR UPDATE SKIP LOCKED`), a syrový výstup modelu (`raw_text` bez patičky,
  `extraction` jsonb, `model`). Do `core.receipt_line` jde až normalizovaný návrh. Úloha
  s `processed_at` je ukončená — pozdní `/result` ani `/fail` ji nezmění. Znovu ji otevře jen
  provozovatel novým rozpoznáním (`POST /api/worker/receipts/requeue`, `requeued_at` je kdy
  naposled; `docs/ai.md`, „Nové rozpoznání"). `raw_text` proto zůstává i po retenci obrázků:
  je jediný vstup pro nový rozbor, když obrázky už nejsou.
- **`ai.receipt_line_hint`** — návrh lokálního modelu k řádku účtenky pro formulář nového
  zboží: `category_id` a jen rozměr gramáže `net_content_uom` (`G`/`KG`/`ML`/`L`, číslo model
  nedodává). Poradní údaj mimo `core` ze stejného důvodu jako `ai.receipt_job`; smaže se
  s řádkem. Předvyplnění skládá `NewProductDefaultsService` a návrh modelu má v něm nejnižší
  přednost (`docs/ai.md`, „Návrh kategorie a jednotky").
- **`auth.api_token`** — strojové tokeny (scope `RECEIPT_WORKER` pro worker, `LABEL_CURATOR`
  pro kurátorství označení, `NOTICE_AGENT` pro agenta upozornění; token dostane jen roli svého
  scope), v DB jen SHA-256, prefix `kcw_`. Stroj nemá `app_user`.

## Upozornění ke zboží

Zdroj pravdy `docs/upozorneni.md`. Proč tabulky vypadají takhle:

- **`core.product_notice` je v `core`**, i když návrhy zakládá model: zveřejněný text je
  vlastní (moderátor ho schválil vlastními slovy s odkazem na zdroj), ne kopie článku. Návrh
  (`DRAFT`) i zamítnutý (`REJECTED`) leží v téže tabulce, aby agent viděl, co už navrhl; čistý
  export je může vynechat podle `status`. Syrové položky ze zdrojů a výsledek třídění modelem
  jsou strojový výstup → `ai.notice_source_item`, mimo čistý export.
- **Vazba je samostatná tabulka** (`core.product_notice_link`), ne pole na upozornění: jedno
  stažení se týká víc zboží s různými šaržemi a může platit jen pro prodejny jednoho řetězce.
  Vazba jen s `chain_id` je problém řetězce bez konkrétního zboží.
- **Šarže je text** (`lot_text`) — formáty zdrojů se liší a porovnání se šarží na obalu dělá
  stejně člověk.
- **`sentiment` je uložený**, i když ho určuje `kind` — kvůli filtru veřejného seznamu.
- **Platnost je datum** (`valid_from`/`valid_until`), ne okamžik — počítá se v časové zóně
  `Europe/Prague`.
- **Nález existuje i bez zboží** — `core.product_notice_subject` drží zboží tak, jak ho uvádí
  zdroj (ověřený GTIN-14, značka, model, šarže), takže se nález spáruje i se zbožím, které
  vznikne až po něm. Je to vlastní tabulka, ne vazba s `product_id NULL`: vazba říká „týká se
  tohohle zboží v katalogu", subjekt „zdroj jmenuje tohle zboží".
- **Překlady shrnutí jsou `core.product_notice_i18n`** po vzoru `core.category_i18n`; primární
  text zůstává na `core.product_notice` (jeden zdroj pravdy pro primární jazyk, jako
  `core.product.name`).
- **Zboží od agenta má `created_via = AGENT`** (DRAFT, bez autora) — jde ho rozlišit, doplnit
  nebo sloučit; hodnoty z OFF se ani tady do `core.product` nekopírují.

## Akční letáky

Zdroj pravdy `docs/letaky.md`. Proč tabulky vypadají takhle:

- **Cena z letáku je `core.price_announcement`, ne `core.price_observation`.** Observace je
  „kdy to člověk viděl“ (`observed_at` v minulosti), leták je oznámení obchodu o platnosti od–do,
  často budoucí. Oznámení do `agg.*` nevstupuje a na observace se nepřevádí. Jedno oznámení
  pro celý řetězec by jinak vyrobilo observaci u každé provozovny a ovládlo medián přes
  provozovny.
- **Oznámení je na úrovni řetězce** (`chain_id` povinné, `store_id` rezervované pro regionální
  leták). Snapshot `net_content_base` a generovaná `unit_price` fungují stejně jako
  u observace.
- **Z `core` žádný cizí klíč do `ai`.** Návrhy modelu, soubory a konfigurace zdrojů
  (`ai.leaflet*`) jsou mimo čistý export a vazbu na oznámení nese `ai.leaflet_item
  .announcement_id`. Opačný směr by rozbil obnovu čistého exportu.
- **Přečtení stránky modelem (`ai.leaflet_page_reading`) má klíč podle otisku obrázku**, ne podle
  letáku. Přežije tak nový pokus, který řádky `ai.leaflet_page` nahrazuje, a slouží i jinému
  letáku se stejnou stránkou.
- **Zboží z letáku má `created_via = LEAFLET`.** Je to bezkódová položka řetězce
  (`catalog_scope = CHAIN`), `ACTIVE`, protože ho potvrdil moderátor. Spárovat ho s EAN
  položkou jde běžným sloučením.

## Co ještě není implementováno

### Open Food Facts — zpětné publikování oprav

Samotný EAN lookup, cache OFF snapshotu a použití OFF hodnot jako výchozích při založení
produktu jsou HOTOVÉ (`docs/stav-implementace.md`, „Open Food Facts") — tahle sekce popisovala
ranou fázi vývoje, dnes by čtenáře matla. Jediné, co z původního záměru zbývá: appka umí
komunitní opravu jen uložit lokálně (`core.product_user_edit`), ne ji poslat zpátky do OFF.
Odeslání zpět do OFF je mimo dnešní rozsah.

`agg.price_weekly_national` (týdenní řady pro delší grafy), skupiny důvěry (`core.trust_group`,
`core.trust_edge`), `core.user_flag`, `core.watch_subscription`, lokální dodavatelé
(`core.supplier`, `core.supplier_offer`) a `core.access_policy` — to všechno patří do dalšího
rozvoje (`docs/README.md`, „Terminologie fází"). Tabulky pro ně ještě nejsou v changelogu, aby
se neležel mrtvý kód/schéma, které nikdo nepoužívá. Recenze (`core.product_review`) mají dnes
jen binární viditelnost textu (přihlášený/anonym, T1 v `docs/reputace.md`) — jemnější
`PUBLIC`/`GROUPS`/`PRIVATE` z původního plánu by dávalo smysl až se skupinami důvěry, zatím by
neměl co rozlišovat.

Nápady mimo tenhle plán (název věrnostního programu podle obchodu, ceny předem z akčního
letáku, nákup podle receptu nebo seznamu) jsou v `docs/rozvoj.md`; načtení účtenky je popsané
výš v „Účtenky".

**Konsolidační job** (vyhodnocuje `processed_at IS NULL` frontu z "Uživatelská vrstva nad
globálními daty" výš a rozhoduje, kdy patch/nový záznam povýšit na `verified_at`) taky ještě
není napsaný — vyhodnocovací pravidlo zatím není známé. Existuje jen to, co bude potřebovat
(sloupce, fronta), aby šel dopsat bez další migrace. Dokud neběží, je `verified_at` u
všeho `NULL` a klient všude ukazuje "neověřeno" — to je záměr, ne dočasná chyba k opravě.

## GraphQL kontrakt: breaking change bez verzování (historie) a dnešní pravidlo

Dva breaking changy proběhly ještě před nasazením, kdy „nic není nasazené a mobil i web se
aktualizují společně s backendem" byla platná úvaha — dnes už není, appka je v provozu od
2026-08-24 (`docs/vydani.md`) a starší mobilní APK můžou být v terénu. Ponecháno jako historický
záznam PROČ jsou typy takové, jaké jsou, ne jako platný návod pro budoucí změny:

- `searchProducts` změnilo návratový typ z `[Product!]!` na `ProductSearchResult!` (přidání
  filtrů obchod/město, řazení a agregátů v `ProductSearchItem`).
- `Store.lat`/`Store.lon` změnily typ z `Float!` na `Float` (nullable) kvůli obchodům založeným
  bez GPS — viz „Identita provozovny" výš.

**Dnešní pravidlo, už implementované:** budoucí breaking change (změna typu existujícího pole,
non-null → nullable a naopak) se nedělá tiše — appka místo toho zvedne
`app.client.min-android-version` (`application.yml`) na `versionCode` prvního APK, které change
obsahuje. `ClientVersionFilter` pak starším klientům vrátí srozumitelnou chybu „aktualizuj
appku" místo tichého pádu dotazu nebo nevysvětleného selhání na `null` (`docs/vydani.md`,
„Verzování a vydání"). Přesně tenhle mechanismus se použil, když se `rateProduct(grade:)`
přejmenovalo na `rateProduct(stars:)` a otočila se škála. Nekompatibilní pole vedle sebe (nebo
verzované schéma) zůstává řešením pro změny, které i takhle zablokovaný starý klient nemá
snést — rozhodnout se má předem, ne až ve chvíli, kdy se to poprvé stane.
