# Akční letáky

Ceny z akčních letáků řetězců se rozpoznávají strojově a zveřejní je až moderátor. Leták je
veřejný dokument obchodu, a proto ho smí číst hostovaný model (viz „AI a soukromí“ níž). Tento
dokument je **jeden zdroj pravdy** pro stavy letáku, prahy, zdroje, API agenta a postup moderace.
Platí stejné pravidlo jako u prahů v `docs/reputace.md` a `docs/upozorneni.md`.

## Stav

| Fáze | Obsah | Stav |
|---|---|---|
| 1 | datový model, strojové API agenta, moderace na webu, ruční nahrání, zdroje spravované adminem | hotovo |
| 2 | agent na VPS (`tools/letaky/`): stahování ze zdrojů, rendering stránek, vision model | hotovo |
| 3 | zobrazení akcí z letáků u zboží (web, mobil) | hotovo |
| — | regionální leták (jen vybrané provozovny), leták jako zdroj označení pro párování účtenek | další rozvoj |

## Zásady

- **Model nic nezveřejňuje ani nepropojuje.** Vrací jen návrh: řetězec, platnost a položky
  s cenou a místem na stránce. Kandidáty ze zboží katalogu hledá server, ne model. Zboží založí
  a cenu zveřejní až **Schválit leták** moderátora. Kolik toho model trefí, na tom nic nezávisí.
- **Leták je oznámení, ne pozorování.** Cena z letáku je výrok obchodu o budoucí nebo běžící
  platnosti, nikdo ji neviděl v regále. Proto má vlastní tabulku `core.price_announcement`
  (zadání a rozvaha: `docs/rozvoj.md`, „Ceny předem z akčního letáku“). Do
  `core.price_observation`, `agg.price_current`/`agg.price_daily` ani do váženého mediánu
  **nevstupuje nikdy** a na observace se nepřevádí. Graf vývoje ceny dál ukazuje jen to, co lidé
  viděli. Akce z letáku se zobrazuje vedle něj jako samostatný údaj „Akce v letáku“.
  - Na observace se oznámení nepřevádí ani v den začátku platnosti. Jedno oznámení na řetězec
    by vyrobilo observaci u každé provozovny a medián přes provozovny by tvořila jedna
    deklarace obchodu.
  - Co se stane, když obchod akci nedodrží, ukáže srovnání oznámení s observacemi z regálu
    (další rozvoj). Data na to jsou: obě tabulky mají řetězec, zboží, druh ceny a datum.
- **Žádný `LEAFLET` v `evidence_kind`.** Leták je původ jiného typu záznamu
  (`core.price_announcement.origin`), ne druh důkazu u observace (`docs/rozvoj.md`, „Zdroj
  ceny“).
- **Struktura letáku z modelu, ne z regexů. Je to vědomý rozdíl proti účtenkám.** U účtenky
  regexy vytahují strukturu ze strojového tisku jednoho formátu na řetězec. Model tam tiše
  zahazoval řádky a nikdo by to neviděl (`.claude/rules/uctenky.md`). Leták je grafika bez
  pevného rozvržení, regexy na něj nestačí. Chybu modelu tu zachytí moderátor: každou položku
  vidí vedle výřezu stránky a nic se nezveřejní bez jeho schválení.
- **Obrázky letáků nejsou v `core.media`.** Leták je autorské dílo obchodu. Veřejně se
  zobrazují jen fakta z něj (zboží, cena, platnost), ne stránky. Soubory vidí jen moderátor
  (`private, no-store`) a smažou se `app.leaflet.file-retention-days` po konci platnosti.
  Rozpoznaná data a oznámení zůstávají.

## Datový model

| Tabulka | Schéma | Účel |
|---|---|---|
| `ai.leaflet_source` | ai | zdroje letáků; spravuje je **jen admin** na webu (`/admin/leaflet-sources`) |
| `ai.leaflet` | ai | jeden leták (soubor podle sha256), stav zpracování, návrh a potvrzení řetězce a platnosti |
| `ai.leaflet_page` | ai | vyrenderované stránky (obrázek, rozměry, otisk `image_sha256`) |
| `ai.leaflet_page_reading` | ai | odpověď modelu ke stránce podle otisku obrázku („Co se čte jen jednou“) |
| `ai.leaflet_item` | ai | rozpoznané položky s výřezem (`bbox`), kandidáti ze serveru, úpravy moderátora |
| `core.price_announcement` | core | zveřejněná akční cena řetězce s platností od–do (`OWN`, patří do čistého exportu) |

Pracovní data (návrhy modelu, soubory, konfigurace zdrojů) jsou ve schématu `ai`, mimo čistý
export. Platí stejný důvod jako u účtenek a upozornění (`docs/ai.md`, „Kde to běží“).

- `core.price_announcement` nemá cizí klíč do `ai`. Čistý export (`pg_dump --schema=core
  --schema=agg`) by jinak odkazoval na tabulku mimo dump. Vazbu nese `ai.leaflet_item
  .announcement_id`.
- **`net_content_base` se snapshotuje na oznámení** ze stejného důvodu jako u observace:
  pozdější oprava gramáže zboží nesmí přepsat jednotkové ceny už zveřejněných akcí.
- Unikátní index `(product_id, chain_id, price_kind, valid_from)` pro aktivní oznámení.
  Stejná akce ze dvou letáků (celostátní i regionální) se nezdvojí. Kolize při schválení vrátí
  chybu `LEAFLET_ANNOUNCEMENT_DUPLICATE` s položkou a celé schválení se vrátí.
- Druh ceny je `PROMO`, `CLUB_CARD` nebo `MULTIBUY` (`REGULAR` a `CLEARANCE` leták
  neohlašuje). U `MULTIBUY` se vyplňuje `multibuy_qty`/`multibuy_total`, `price_amount` je součet
  za N kusů a `net_content_base` je gramáž × N. Je to stejná konvence jako u observace
  (`PriceObservationService`), takže `unit_price` vychází po slevě.
- **Gramáž snapshotu se bere z veřejné vrstvy zboží** (`ProductOverlayService.applyOverlay`
  bez osobního patche), ne z `core.product`. Zboží z Open Food Facts má v `core.product`
  gramáž NULL (hodnoty OFF se do core nekopírují), takže 15 Kč za 150g jogurt by jinak vyšlo
  15 Kč/kg místo 100 Kč/kg.
- **Váhová položka nese základ ceny** `ai.leaflet_item.quantity_basis` (`PER_KG`/`PER_L`).
  Váhové zboží gramáž nemá, z prázdné dvojice gramáže tedy nejde poznat, jestli je cena za
  kilogram, nebo za litr. Model ho vrací jako `za` (`"kg"`/`"l"`), moderátor ho volí v editoru.

### Stavy letáku

`QUEUED → PROCESSING → RECOGNIZED → APPROVED`, z `RECOGNIZED` také `REJECTED`. `FAILED`
nastane po `app.leaflet.max-attempts` neúspěšných pokusech. Moderátor může selhaný leták vrátit
do fronty (`requeueLeaflet`). Lease a `leaseUntil` jako identifikátor pronájmu fungují stejně
jako u účtenek (`docs/ai.md`, „Účtenky“): hlášení ze staršího, mezitím vypršelého pronájmu se
ignoruje.

Položka: `PENDING → APPROVED | SKIPPED`. Schválit leták jde, jen když nezůstala žádná
`PENDING` položka, řetězec a platnost jsou vyplněné a `valid_to` je nejdřív dnes. Prošlý leták
se zveřejnit nedá, jen zamítnout.

### Co se čte jen jednou

Stejný leták ani stejnou stránku model nečte opakovaně. Hlídají to dvě úrovně:

1. **Soubor.** `ai.leaflet.file_sha256` je unikátní. Stejný soubor ze zdroje i z ručního nahrání
   vrátí už existující leták, i schválený nebo zamítnutý.
2. **Stránka.** Agent uloží odpověď modelu hned po přečtení stránky do
   `ai.leaflet_page_reading`. Klíčem je sha256 obrázku, který model dostal. Shodné stránky
   jednoho letáku se čtou jednou. Před čtením si agent vyžádá uložená přečtení a modelu pošle jen zbytek. Pokrývá to:
   - opakovaný pokus poté, co jednu stránku nešlo přečíst, neprošlo odeslání výsledku nebo
     agent spadl;
   - přegenerované PDF (jiná metadata, tedy jiný otisk souboru) se stejnými stránkami. Vznikne
     druhý leták k moderaci, ale bez nového čtení.

Znovu se čte jen:

- stránka, kterou se přečíst nepodařilo, nebo jejíž uložené přečtení neprošlo kontrolou agenta
  (nové ho nahradí);
- leták, jehož výsledek server odmítl (například přes `app.leaflet.max-items`). Ze stejných
  přečtení by vznikl stejný výsledek, leták proto hned skončí jako `FAILED`, přečtení se smažou
  a nové čtení spustí až moderátor návratem do fronty. Výpadek při odesílání přečtení nemaže;
- leták, který moderátor vrátil z `RECOGNIZED` (`requeueLeaflet` jeho přečtení smaže). Návrat
  z `FAILED` přečtení nechá a dočtou se jen chybějící stránky;
- stránka, jejíž přečtení se `app.leaflet.file-retention-days` nepoužilo a smazala ho retence.

Řetězec, který model dostal v kontextu, se s přečtením neukládá: model ho podle promptu jen
opakuje a v jiném letáku se stejnou stránkou by určil cizí řetězec. `ai.leaflet.models` uvádí
modely, které stránky skutečně přečetly, i u převzatých.

Stránky, které jsou si jen podobné, se nepárují: dva letáky se můžou lišit jedinou cenou.
Kolik stránek se přečetlo a převzalo, ukazuje řádek `SOUHRN` (`pagesRead`, `pagesReused`).

## Moderace

Web, `/moderation`, záložka „Letáky“ (mobil moderaci nemá, stejně jako zbytek moderace):

1. Seznam letáků podle stavu (výchozí `RECOGNIZED`), tlačítko **Nahrát leták** (PDF nebo
   obrázky, nejvýš `app.leaflet.max-file-mb`, řetězec lze zvolit předem).
2. Detail `/moderation/leaflets/:id`:
   - **vlevo** stránka letáku se zvýrazněným výřezem vybrané položky (zoom, listování);
   - **vpravo** hlavička (řetězec, platnost od–do) a položky.
   - U každé položky jde opravit název, značku, gramáž (vždy dvojice hodnota + jednotka,
     `.claude/rules/formular-zbozi.md`), cenu, běžnou cenu, druh ceny, multibuy a platnost
     položky, pokud se liší od letáku.
   - Zboží se vybere z kandidátů serveru, hledáním v katalogu, nebo se zvolí „Nové zboží“.
     Akci řetězce smí nést jen globální zboží nebo zboží téhož řetězce, nikdy zboží jedné
     provozovny (`ProductScopeService.isAvailableInChain`). Hledání proto nabídne jen takové
     zboží a server to kontroluje při výběru i při schválení (`LEAFLET_ITEM_PRODUCT_SCOPE`),
     protože řetězec v hlavičce se může změnit až po výběru zboží.
   - Chybějící položku jde přidat ručně. Rozpracovaná nová položka se počítá jako neuložená
     změna a brání schválení letáku, jinak by ji schválení zahodilo.
3. **Schválit položku / Přeskočit**, hromadně „Schválit položky s jistotou ≥
   `app.leaflet.bulk-approve-min-confidence`“. Hromadné schválení vynechá položky bez
   zvoleného zboží i bez volby „Nové zboží“.
4. **Schválit leták** v jedné transakci:
   - založí zboží pro položky s volbou „Nové zboží“ (`ProductCatalogService.leafletItem`:
     bezkódové, `catalog_scope = CHAIN`, `created_via = LEAFLET`, `ACTIVE`, protože ho
     potvrdil moderátor);
   - pak oznámení. Bezkódová položka se stejným normalizovaným názvem v rozsahu řetězce se
     použije znovu, stejně jako u zboží z účtenky, ale jen se stejným balením (váhový režim,
     veličina, gramáž a známá značka). Leták odděluje gramáž od názvu, takže máslo 125 g
     a 250 g mají stejný název. Při rozporu schválení skončí chybou
     `LEAFLET_ITEM_PRODUCT_CONFLICT` s číslem položky a moderátor vybere zboží ručně, nebo upraví
     název (druhé zboží se stejným názvem v rozsahu řetězce nedovolí
     `uq_product_generic_name_scope`).
5. **Zamítnout** (důvod povinný): leták zmizí z fronty, soubor zůstane do konce retence kvůli
   deduplikaci. **Stáhnout oznámení**: jednotlivou zveřejněnou akci skryje (`WITHDRAWN`, důvod
   povinný).

## Zdroje letáků

Spravuje je **jen admin** (`auth.app_user.is_admin`) na webu, `/admin/leaflet-sources`.
Zdroj je vždy vázaný na řetězec:

| `fetch_kind` | Význam |
|---|---|
| `DIRECT_PDF` | stálá URL, na které řetězec vystavuje aktuální leták (agent ho stáhne a podle sha256 pozná, jestli je nový) |
| `INDEX_PAGE` | stránka s odkazy na letáky. Agent z ní vezme odkazy, které odpovídají regexu `link_pattern` (nejvýš `app.leaflet.max-links-per-source`) |

Agent kontroluje zdroj nejdřív po `check_interval_hours` od poslední kontroly a výsledek
i chybu zapíše zpět (`last_checked_at`, `last_error`). Admin vidí chybu u zdroje a může zdroj
vypnout nebo spustit kontrolu hned. Pole `terms_note` je poznámka k podmínkám užití webu
řetězce. Zdroj se zapne až po jejich ověření (robots.txt, podmínky).

**Kam agent smí.** Obsah cizí stránky nesmí řídit síťové požadavky agenta na VPS
(`tools/letaky/fetch.py`). Každá URL, tedy odkaz ze stránky zdroje i každé přesměrování, musí:

- být https;
- mířit na registrovanou doménu URL zdroje (i se subdoménami) nebo na hostitele z pole
  `allowed_hosts` (typicky CDN řetězce, nejvýš 10 holých doménových jmen);
- mít jen veřejné IP adresy (žádný localhost, privátní síť ani metadata cloudu).

Odkaz mimo povolené hostitele se ze stránky vůbec nevezme.

## Strojové API pro agenta

Token `ApiTokenScope.LEAFLET_AGENT`, cesta `/api/agent/leaflets/**`
(`LeafletAgentController`). Chyby nesou prostou zprávu (vzor `CuratorLabelController`).

| Endpoint | Účel |
|---|---|
| `GET /sources/due` | zapnuté zdroje, které jsou na řadě |
| `POST /sources/{id}/checked` | výsledek kontroly zdroje (`error` null = v pořádku) |
| `POST /` (multipart `file`, `sourceId`, `originalUrl`) | nový leták. Stejný sha256 vrátí existující (`created: false`) |
| `POST /lease?limit=` | dávka letáků ke zpracování (`QUEUED` a vypršelé `PROCESSING`), i z ručního nahrání |
| `GET /{id}/file` | původní soubor |
| `POST /{id}/pages` (multipart `page`×N, `leaseUntil`, `offset`) | vyrenderované stránky (JPEG/PNG, celkem nejvýš `app.leaflet.max-pages`) po dávkách: `offset=0` nahradí stránky předchozího pokusu, další dávka navazuje přesně za poslední uloženou (jinak `LEAFLET_STATE_INVALID`). Dávka drží request pod `server.tomcat.max-part-count` a `max-request-size`. Nahrazené soubory se mažou až po commitu, nově zapsané se při rollbacku uklidí |
| `GET /{id}/readings?leaseUntil=` | uložená přečtení nahraných stránek (`page`, `model`, `data`), ty agent modelu neposílá |
| `POST /{id}/pages/{n}/reading` (`leaseUntil`, `model`, `data`, `replace`) | uloží odpověď modelu ke stránce. První uložená platí, další se ignoruje; `replace` nahradí přečtení, které neprošlo kontrolou agenta |
| `POST /{id}/result` | položky, odhad platnosti a názvy modelů. Server dohledá kandidáty a nastaví `RECOGNIZED` |
| `POST /{id}/fail` | chyba zpracování (`leaseUntil` jako identifikátor pronájmu). `resultRejected` = server odmítl obsah výsledku: rovnou `FAILED` a smazat přečtení |
| `GET /chains` | řetězce (id, název, země) pro odhad řetězce modelem; agent hledá jen v zemi úlohy (`country`, u ručního nahrání země zvolená v dialogu, `ai.leaflet.country`); řetězec jiné země server z výsledku nepřevezme, určoval by i měnu, stejný název mívá v každé zemi jiný řetězec |

## Prahy a konfigurace (`app.leaflet.*`)

| Klíč | Výchozí | Význam |
|---|---|---|
| `max-file-mb` | 30 | největší nahraný soubor (pod `spring.servlet.multipart.max-file-size` 32 MB) |
| `max-pages` | 60 | nejvíc stránek na leták |
| `lease-minutes` | 30 | jak dlouho drží agent leták |
| `max-lease-batch` | 3 | nejvíc letáků na jeden lease |
| `max-attempts` | 3 | pokusy před `FAILED` |
| `max-items` | 600 | nejvíc položek na leták (víc je chyba výsledku) |
| `max-links-per-source` | 5 | odkazy z jedné stránky `INDEX_PAGE` |
| `candidates-per-item` | 5 | kandidáti ze zboží katalogu u položky |
| `candidate-min-similarity` | 0,35 | dolní práh podobnosti názvu (pg_trgm) pro kandidáta |
| `bulk-approve-min-confidence` | 0,85 | hromadné schválení položek na webu |
| `file-retention-days` | 30 | smazání souborů a stránek po `valid_to` (zamítnutý nebo selhaný leták: po vytvoření), přečtení stránek od posledního použití |

## AI a soukromí

Agent `tools/letaky/` běží na VPS a volá **hostovaný vision model**. Výchozí je
`deepseek-flash` přes Anthropic-kompatibilní API, který od 2026-09 přijímá obrázky.

Ceník ověřený 2026-12-20:
- mimo špičku $0,15/1M vstupu (cache miss), $0,60/1M výstupu;
- obrázek se počítá nejvýš jako 1024 tokenů;
- jedna stránka letáku tak vyjde zhruba na desetiny centu.

Záloha je Claude Haiku 5.5 přes Anthropic API. Přepíná se profilem jako u upozornění
(`KC_LLM_PROFILE`, `tools/letaky/README.md`).

DeepSeek má thinking ve výchozím stavu zapnutý. Profil ho vypíná (`VISION_THINKING=disabled`):
přepis stránky do JSON ho nepotřebuje a platí se jako výstup. Strop odpovědi na stránku je 16 000
tokenů (`KC_VISION_MAX_TOKENS`). Uťatá odpověď stránku neuloží, chyba u letáku uvede počet
výstupních tokenů a typy bloků odpovědi.

Je to **stejná vědomá výjimka** z `docs/ai.md`, „Proč lokálně“, jako u upozornění. Do modelu
jde výhradně **veřejný leták obchodu** a seznam řetězců. Žádný uživatelský obsah, ceny od lidí,
účtenky ani katalog. Párování na zboží dělá server. Ruční nahrání moderátorem na tom nic nemění:
nahrává se veřejný leták, ne fotka od uživatele. Kdyby měli letáky nahrávat běžní uživatelé,
výjimka by se musela přehodnotit (fotka z obchodu může zachytit lidi).
