# Upozornění ke zboží

Sekce, která uživateli řekne, že zboží má věnovat pozornost — v negativním smyslu (stažení
z prodeje, nález SZPI/SVS, propadnutí v testu) i v pozitivním (vítěz nebo dobrý výsledek testu,
ocenění kvality). Dokument je **jeden zdroj pravdy** pro druhy upozornění, prahy platnosti,
zdroje, právní zásady a postup moderace — stejné pravidlo jako u prahů v `docs/reputace.md`.

## Stav

| Fáze | Obsah | Stav |
|---|---|---|
| 1 | datový model, GraphQL, moderace na webu, ruční zakládání, strojové API pro agenta | hotovo |
| 2 | agent na VPS (`tools/upozorneni/`) — třídění a návrh přes Claude API | hotovo, nasazení podle `tools/upozorneni/README.md` |
| 3 | zobrazení uživatelům: detail zboží, ikonka u fotky, sken, účtenka, seznam (web i mobil) | hotovo, viz „Zobrazení" |
| 4 | denní agent nálezů ze zdrojů víc zemí (DeepSeek přes `claude -p`), automatika jen u úředních zdrojů s EAN, překlady, filtr zemí a kategorií, „Týká se tvého zboží" | hotovo, viz „Nálezy z úředních zdrojů a testů" |

## Zásady

- **Model nerozhoduje, automaticky jen deterministická pravidla** (`docs/ai.md`, „Upozornění
  ke zboží"). Bez moderátora se zveřejní jen nález z **úředního zdroje** (seznam určuje server,
  `app.notice.official-sources`, ne agent — a URL nálezu musí ležet na doméně toho úřadu,
  samotné id zdroje od agenta nestačí; jinak jde nález do fronty) a se zbožím se automaticky propojí jen při **přesné
  shodě EAN, který zdroj výslovně uvádí** — server ho ověří kontrolním součtem a výskytem
  v textu nebo strukturovaných datech zdroje, ne podle výstupu modelu. Všechno ostatní
  (nález z webového vyhledávání, shoda podle názvu) je návrh (`DRAFT` / vazba `SUGGESTED`)
  do fronty moderátora. Moderátor může cokoli stáhnout.
- **Upozornění se týká zboží nebo řetězce, nikdy uživatele.** Push přes Google ani e-mail
  nejsou. Kdo má zboží se stejným EAN (vlastní ceny, potvrzené účtenky), dozví se to v appce:
  na webu odznak a sekce „Týká se tvého zboží", v mobilu lokální notifikace z denní kontroly
  (`docs/soukromi.md`, „Upozornění na vlastní zboží").
- **Jen fakta ze zdroje, vlastními slovy, vždy s odkazem na zdroj.** Článek se nekopíruje
  (autorské právo), text upozornění je vlastní (`data_origin` se tu nepoužívá, tabulka je celá
  `OWN`). U negativního upozornění musí být konkrétní zdroj; šarže nebo datum minimální
  trvanlivosti se uvádí, kdykoli je zdroj uvádí — upozornění se pak týká jen jich. Na celé
  zboží platí jen tehdy, když to tak říká zdroj.
- **Raději žádná vazba než špatná.** Špatně propojené negativní upozornění poškodí nevinný
  výrobek. Proto potvrzuje člověk a agent smí navrhnout jen zboží, které mu katalog vrátil.
- **Stažení moderátorem** (`WITHDRAWN`, s povinným důvodem) upozornění okamžitě skryje —
  oprava chyby nesmí čekat na konec platnosti.

## Druhy a sentiment

| `kind` | Sentiment | Typická závažnost | Výchozí platnost |
|---|---|---|---|
| `RECALL` — stažení z prodeje, výzva k vrácení | NEGATIVE | `HIGH` | 90 dní |
| `AUTHORITY_FINDING` — nález SZPI/SVS/ČOI | NEGATIVE | `INFO` | 365 dní |
| `TEST_NEGATIVE` — propadlo ve srovnávacím testu | NEGATIVE | `INFO` | 24 měsíců |
| `TEST_POSITIVE` — vítěz/dobrý výsledek testu | POSITIVE | `INFO` | 24 měsíců |
| `AWARD` — ocenění kvality (Klasa, Regionální potravina) | POSITIVE | `INFO` | 24 měsíců |

Sentiment je určený druhem (`NoticeKind.sentiment()`), v DB je uložený kvůli filtru a indexu.
`HIGH` znamená „nejíst/nepoužívat, vrátit" — smí ho mít jen `RECALL`, a to jen když to říká
zdroj. Výchozí platnost je jen předvyplnění (`app.notice.default-validity-days.*`), moderátor ji
mění; `valid_until = NULL` znamená bez konce.

Recepty se mění a test z doby před dvěma lety už o dnešním výrobku nevypovídá — proto i pozitivní
upozornění končí.

## Vazby (`core.product_notice_link`)

Jedno upozornění může mířit na víc zboží a řetězců:

- `product_id` + volitelně `chain_id` — zboží (např. stažené jen z prodejen jednoho řetězce,
  typicky privátní značka);
- jen `chain_id` — problém řetězce bez konkrétního zboží (např. hygienické nedostatky
  prodejen);
- `lot_text` — šarže / datum minimální trvanlivosti přesně podle zdroje, jako text (formáty
  zdrojů se liší a strojové porovnání se šarží na obalu stejně dělá člověk). `NULL` znamená
  celé zboží, ne chybějící údaj. Delší než 300 znaků se odmítne (`NOTICE_LOT_TOO_LONG`,
  agentovi HTTP 400), nikdy neořízne — oříznutím by se tiše zveřejnil užší rozsah stažení.
  Nástroj agenta (`tools/upozorneni/agent.py`) takovou šarži před odesláním vynechá a napíše
  to do poznámky moderátorovi — jinak by opakované 400 položku po třech pokusech zahodilo
  a stažení by se ztratilo.

Na stejné zboží v témže řetězci má upozornění nejvýš jednu vazbu (`uq_product_notice_link`).
Když jich agent v návrhu pošle víc, server je sloučí, ne zahodí: šarže se spojí (`L123; L456`),
vazba bez šarže (celé zboží) přebije šarže ostatních, jistota se vezme nejvyšší. Nevejdou-li
se spojené šarže do limitu, vazba jde na celé zboží (širší varování, ne užší) a šarže dostane
moderátor do poznámky. Editor moderátora duplicitní vazbu uložit nedovolí.
Vazba vede vždy na zboží v katalogu (`ACTIVE`/`DRAFT`): sloučené zboží (`MERGED`) se při
uložení přeloží na cíl sloučení, odmítnuté (`REJECTED`) neprojde — agentovi se zahodí,
moderátorovi se uložení odmítne. Jen u NOVÉ vazby: už uložená vazba na zboží, které moderátor
zamítl až potom, při dalším uložení projde, jinak by se kvůli ní neuložila ani oprava překlepu.
Veřejně se takové zboží neukáže (vazba vrátí `product: null`, stejná viditelnost jako
`product(id)` — skryté a zamítnuté vidí jen moderátor) a ke zveřejnění se nepočítá: zveřejnit
jde jen s potvrzenou vazbou na řetězec nebo na zboží, které vidí anonym (`ACTIVE`/`DRAFT`
a neskryté). Že vazba zboží má, i když ho čtenář nevidí, říká `ProductNoticeLink.hasProduct` —
„jen řetězec" je vazba bez zboží, ne vazba s `product: null`.

Sloučení zboží vazby přesune na cíl; má-li upozornění vazbu na zdroj i cíl, zůstane jedna
a převezme potvrzení zdroje. Šarže: potvrzená + navržená vazba → jen šarže potvrzené (šarži,
kterou odhadl agent, sloučení nezveřejní); stejný stav a jedna bez šarže → bez šarže (celé
zboží se nezúží); jinak se spojí („šarže cíle; šarže zdroje"), žádná nezmizí. Nevejde-li se
spojení do `lot_text` (300 znaků),
sloučení se odmítne (`MODERATION_PRODUCT_MERGE_NOTICE_LOT_CONFLICT`) — oříznutí by tiše
ztratilo část dotčených šarží, moderátor je nejdřív sjednotí v upozornění
(`ProductMergeService`).

Při zobrazení na účtence (fáze 3) platí upozornění jen tehdy, když datum nákupu není starší než
`valid_from − app.notice.receipt-lookback-days` (30 dní — zboží koupené dlouho před stažením už
je typicky snědené, ale stažení se vyhlašuje se zpožděním) a řetězec vazby je prázdný nebo
odpovídá řetězci účtenky. A jen u řádku `MATCHED` (potvrzený nákup) nebo `SUGGESTED` (návrh
serveru — stažení má být vidět už při kontrole účtenky); `IGNORED` a `UNMATCHED` nikdy,
uživatel tím řekl, že párování nesedí.

## Zobrazení

Web i mobil ukazují jen to, co vrátí server (`PUBLISHED` v době platnosti, `CONFIRMED`
vazby). Klient nic nefiltruje ani nepřepočítává:

- **Ikonka u miniatury** (`Product.noticeBadge`: sentiment + nejvyšší závažnost) ve výsledcích
  hledání, na zápisu ceny, v párování a dopárování řádku účtenky. HIGH = výrazný trojúhelník,
  ostatní negativní = trojúhelník, pozitivní = pohár/ocenění; vždy s textovou alternativou.
- **Řádek účtenky bere ikonku z `ReceiptLine.notices`, nikdy z `product.noticeBadge`** — badge
  zboží neví nic o datu nákupu ani řetězci účtenky, takže by ukázal i stažení, které se tohoto
  nákupu netýká (filtr výš, „Vazby").
- **Detail zboží:** HIGH karta hned pod názvem (na mobilu by ji jinak odsunuly fotky), ostatní
  nad cenami. Karta nese druh, titulek, text, šarži/řetězec vazby k tomuto zboží, „Platí do"
  (jen je-li `valid_until`), odkaz na zdroj (jen http(s)) a datum zveřejnění. Text má `lang`
  — server vrací krátké shrnutí v jazyce requestu (`core.product_notice_i18n`), jinak primární
  text; v jiném jazyce appky se u něj uvede, v jakém jazyce je. Odkaz na zdroj vede vždy na
  originální stránku; liší-li se její jazyk (`sourceLang`) od jazyka appky, karta řekne, že si
  ji uživatel může přeložit v prohlížeči. Server zdroj nepřekládá ani nekopíruje.
- **Sken / hledání podle EANu / zápis ceny:** má-li zboží HIGH, ukáže se upozornění hned nad
  výsledkem, ještě před otevřením detailu. HIGH smí mít jen `RECALL`, proto popisek „Staženo
  z prodeje" stačí odvodit z badge (ten druh nenese).
- **Účtenka:** souhrnný banner nad položkami („N položek má upozornění", u HIGH výzva
  zkontrolovat šarži) a upozornění u řádku. Na webu se skupina řádků s HIGH sama rozbalí, aby
  banner neposílal hledat do sbalené skupiny.
- **Seznam** `/notices` (web; mobil obrazovka „Upozornění" z úvodu záložky Hledat): filtr druhu
  a sentimentu, stránkování po 20. Nastavení zemí (výchozí země appky + EU) a kategorií
  (kořeny katalogu + „Ostatní"; záchytné „Nezařazeno" posílá web spolu s „Ostatní") žije jen
  na klientovi (web localStorage, mobil SharedPreferences) a na server jde jako parametr
  dotazu. Nad seznamem je sekce „Týká se tvého zboží" (jen přihlášený, filtr jen kategorií). Na webu je odkaz v menu jen v širokém rozvržení — šestá
  položka spodní lišty by zkrátila popisky ostatních; na úzkém displeji vede na seznam karta
  z úvodu hledání.
- **Offline:** upozornění se do zařízení záměrně necachují — stažené (`WITHDRAWN`) upozornění
  má zmizet hned a stará kopie by ho dál ukazovala. Offline stav obrazovky to řekne. Výjimka:
  mobilní výsledek skenu drží odpověď v paměti procesu (`productLookupByCode`), takže do
  restartu appky může ukázat upozornění, které moderátor mezitím stáhl.

## Nálezy z úředních zdrojů a testů

Denní agent (`tools/upozorneni/`, systemd timer, start jen mimo špičku modelu) sbírá hlášení o vadném zboží
a výsledky testů ze zdrojů ve všech zemích, pro které má appka jazyk. **Klíčem je EAN:**
problém zjištěný v Německu uvidí každý uživatel se zbožím stejného EAN, v Česku česky.

**Nález** je upozornění (`core.product_notice`) i bez vazby na zboží; vazba nález–zboží je
dál `core.product_notice_link`. Navíc nese:

- `source` + `source_key` — položka zdroje (číslo alertu Safety Gate, RASFF, URL), jedna položka
  = jeden nález (idempotence, `uq_product_notice_source_key`);
- `country` (země zdroje, `EU` = celoevropský), `source_lang` (jazyk originální stránky),
  `category_id` (kořen stromu kategorií; `NULL` = ostatní), `official`, `auto_published`,
  `confidence`;
- krátké shrnutí ve všech jazycích appky (`core.product_notice_i18n`, max 300 znaků, titulek
  max 120) — primární text zůstává v `title`/`body`/`lang` jako u názvu zboží;
- zboží, jak ho uvádí zdroj (`core.product_notice_subject`: ověřený GTIN-14, značka, model,
  název, šarže) — podle něj se nález spáruje i se zbožím, které vznikne až později.

Jedna sdílená služba `NoticeMatchingService`:

| Případ | Pravidlo |
|---|---|
| **A** úřední zdroj, ověřený EAN, aspoň název a značka | zboží podle kódu najde, jinak založí (`created_via = AGENT`, `DRAFT`, bez autora); vazba `CONFIRMED` (`match_method = EAN_EXACT`), nález se zveřejní (`auto_published`). Kód zamítnutého zboží: nález bez této vazby, druhé zboží se nezakládá |
| **B** bez EAN (nebo EAN ve zdroji chybí) | návrhy vazeb: přesná značka + model (`BRAND_MODEL`), pak `similarity()` z pg_trgm nad `core.norm_text` s prahem `app.notice.match.fuzzy-threshold` (0,55), nejvýš `max-suggestions` (3) — vždy `SUGGESTED` |
| úřední nález bez vazby | zveřejní se v přehledu „Nová upozornění" (`/notices`); návrhy vazeb čekají ve frontě |
| nález z webového vyhledávání (testy) | vždy `DRAFT` do fronty, vazby jen `SUGGESTED`, zboží nikdy nezakládá; denní strop `max-agent-drafts-per-day` |
| **C** nové zboží (ruční založení, sken nad OFF, zboží z účtenky, agent) nebo první EAN doplněný z účtenky (`ProductGtinAddedEvent`) | `ProductCreatedEvent` po commitu → podle GTIN najde subjekty nálezů: zveřejněný úřední → `CONFIRMED`, ostatní `SUGGESTED`; zboží bez EAN jen návrh podle podobnosti (nálezy za `fuzzy-lookback-days`). Chyba párování založení zboží neshodí |

**Ověření EAN:** kód projde jen s platnou kontrolní číslicí GS1, mimo omezený oběh
(`GtinNormalization.isGlobalGtin`) a když se jeho číslice vyskytují v `evidence` — syrovém
textu a strukturovaných datech položky zdroje, které posílá kód agenta, ne model. Slepené
čárové kódy Safety Gate rozdělí agent jen tehdy, když každý kus projde kontrolním součtem.
Výsledek testu z webu nemá text stránky, takže jeho EAN se nikdy neověří (jen návrhy podle názvu).

**Víc výrobků v jedné položce zdroje** jde jako víc subjektů, každý jen s vlastními EAN
a šaržemi. Míří-li dva subjekty na stejné zboží, při rozdílném stavu vyhraje potvrzená vazba
celá (šarže i původ) — šarži z návrhu podle názvu nikdo nepotvrdil; při stejném stavu jedna
bez šarže = celé zboží, jinak se šarže spojí (stejně jako sloučení zboží a editor moderátora).
Šarže se nikde neořezávají: co se nevejde do limitu vazby (300 znaků), dá vazbu na celé zboží
a poznámku moderátorovi.

**Platnost** se počítá od data zdroje (`source_published_at`), ne od importu — historický
nález z prvotního načtení tak neožije na dalších 90 dní; prošlý se uloží (párování, moderace),
ale veřejně se neukáže (výsledek `PUBLISHED_EXPIRED`).

**Zakládání zboží a ODbL:** zná-li EAN Open Food Facts (nebo sesterská databáze: Open Beauty
Facts, Open Pet Food Facts, Open Products Facts, `off.product.source_db`), hodnoty z ní se do
`core.product` nekopírují — název, kategorie i gramáž zůstanou `NULL` a dodá je overlay, stejně
jako u `createProductFromOff`. Název a značka ze zdroje nálezu jsou vlastní (úřední fakta).
Kategorii, kterou nedodá overlay ani nález, nahradí záchytná `nezarazeno` (`Product.category`
je povinná). Sesterské databáze se ptá jen agent (`OpenFoodFactsService.lookupWithSisters`),
sken uživatele jen Open Food Facts — jinak by u neznámého kódu čekal na další dotazy za sebou.
Denní strop `app.notice.max-agent-products-per-day` (300, kontrola pod transakčním zámkem);
co se nevejde, spáruje se při skenu (C).

**Kategorie nálezu** (filtr uživatele), první shoda vyhrává: kategorie propojeného zboží →
kategorie z OFF snapshotu podle EAN (`OffCategoryMapper`) → mapa kategorií zdroje v agentovi
(Safety Gate „Toys" → `detske-zbozi`…) → návrh modelu z výčtu kořenů → ostatní.

**Nastavení uživatele** (web i mobil, jen na klientovi): země zdroje (výchozí: země appky + EU)
a kategorie (výchozí: všechny). Platí pro přehled `/notices`. Pro „Týká se tvého zboží" jen
kategorie — země se záměrně nefiltruje. Detail zboží, sken a účtenka ukazují vše.

**Fronta ke schválení:** `/moderation` → „Upozornění" → „Navržené vazby"
(`moderationNotices(withSuggestedLinks: true)`): návrhy i zveřejněné nálezy s nepotvrzenou
vazbou. Nepotvrzené vazby proto už při zveřejnění nemizí — veřejně se čtou jen `CONFIRMED`.
V editoru jdou opravit i překlady shrnutí (oprava ruší příznak strojového překladu).

## Moderace

Web, `/moderation`, záložka „Upozornění" (mobil moderaci nemá, stejně jako zbytek moderace):

1. Fronta návrhů (`DRAFT`) od agenta i rozpracované vlastní.
2. Editor: druh, závažnost, titulek (≤ 120 znaků), text (≤ 800 znaků), zdroj (URL, název,
   datum), platnost, vazby — potvrdit / odebrat navržené, přidat zboží přes hledání, šarže,
   řetězec. Titulek a text jsou vždy **primární** (jazyk `lang`), nezávisle na jazyku appky
   moderátora; překlady do ostatních jazyků se upravují zvlášť (stejné limity délky, změněný
   překlad přestane být strojový). Nepotvrzené vazby zveřejněním nezmizí, zůstanou návrhem.
3. **Zveřejnit** — vyžaduje titulek, text, URL zdroje, aspoň jednu potvrzenou vazbu (u úředního
   nálezu není nutná), která se veřejně
   ukáže (na řetězec, nebo na zboží viditelné anonymovi — ne zamítnuté ani skryté), a konec
   platnosti nejdřív dnes (`NOTICE_VALIDITY_EXPIRED` — prošlé by mělo stav `PUBLISHED`, ale
   nikde by se neukázalo).
   **Upravit zveřejněné** — stejné podmínky jako zveřejnění, ale platnost se kontroluje jen
   při změně: nový konec v minulosti (`NOTICE_VALIDITY_EXPIRED`) ani začátek v budoucnu
   (`NOTICE_VALIDITY_NOT_STARTED`) projít nesmí — upozornění by zmizelo a moderace by dál
   ukazovala `PUBLISHED`. Nezměněné datum projde, ať jde opravit i už propadlé upozornění;
   na ukončení je **Stáhnout**. Stejně tak vazby: nezměněné potvrzené vazby se znovu
   nekontrolují (zboží mohlo být mezitím zamítnuto nebo skryto), změněné musí obstát jako při
   zveřejnění.
   **Zamítnout** — návrh zmizí z fronty (`REJECTED`, zůstává kvůli deduplikaci agenta).
   **Stáhnout** — zveřejněné upozornění skryje (`WITHDRAWN`, důvod povinný).

## Strojové API pro agenta

Token `ApiTokenScope.NOTICE_AGENT`, cesta `/api/agent/notices/**` (`NoticeAgentController`).
Odpovědi jsou pro nástroj provozovatele, chyby nesou prostou zprávu (vzor
`CuratorLabelController`).

| Endpoint | Účel |
|---|---|
| `POST /items/seen` | ze seznamu `{url, contentHash, …}` vrátí ty, které agent ještě nezpracoval, a nové zapíše i s textem a datem z feedu (`ai.notice_source_item`) — agent je bezstavový |
| `GET /items/pending?limit=` | všechny nezpracované položky do `app.notice.pending-max-days` (30) od prvního zápisu, i s textem — i ty, které už z RSS vypadly |
| `POST /items/processed` | položky uzavře (irelevantní, přeskočené, duplicitní); `POST /drafts` uzavírá své položky sám |
| `POST /items/failed` | zpracování selhalo — po `app.notice.max-item-failures` (3) selháních `seen` položku přestane vracet |
| `POST /items/triage` | uloží výsledek třídění k položce (k ladění promptu) |
| `GET /candidates?ean=&q=&limit=` | kandidáti z katalogu: EAN (normalizovaný na GTIN-14) přesně, jinak podobnost názvu; s nimi seznam řetězců se zemí |
| `GET /recent?days=` | upozornění všech stavů za posledních N dní (deduplikace návrhů) |
| `POST /drafts` | založí `DRAFT` s vazbami `SUGGESTED`; zboží mimo katalog se zahodí, nikdy nepublikuje (starší cesta, denní agent používá `/findings`) |
| `POST /findings?dryRun=` | dávka nálezů (max 200) — `NoticeMatchingService`, každý nález ve vlastní transakci; `dryRun=true` vše provede a odvolá, vrátí, co by se stalo (`PUBLISHED_LINKED`, `PUBLISHED_UNLINKED`, `QUEUED`, `DUPLICATE`, `ERROR`, nové zboží, vazby, zahozené EAN) |
| `GET /config` | jazyky appky, úřední zdroje, `backfill-since`, kořenové kategorie, stropy |
| `GET`/`POST /cursors` | kde agent u zdroje skončil (`ai.notice_source_cursor`) — selhaný běh pokračuje odtud |

„Viděno" ≠ „zpracováno": kdyby `seen` položku rovnou uzavřel, výpadek modelu nebo denní strop
návrhů by stažení z prodeje navždy ztratil. Denní strop (HTTP 429) se proto jako selhání
nepočítá — položka přijde znovu další den. Agent proto nezpracovává současný obsah feedů, ale
`GET /items/pending`: odložená položka (strop návrhů za běh, 429, chyba) z průběžně
obměňovaného RSS do dalšího běhu klidně vypadne nebo přeleze filtr stáří, a čeká dál. Složí se
z uloženého textu s PŮVODNÍM `contentHash`, jinak by ji `processed`/`failed` nenašly.

Strop návrhů za den `app.notice.max-agent-drafts-per-day` (20) — chyba v agentovi nesmí
zaplavit frontu moderátora. Den je kalendářní (od půlnoci Europe/Prague), ne posledních 24 h —
jinak by denní běh spuštěný o chvíli dřív než včera dostal rovnou 429. Kontrolu a zápis řadí za
sebe transakční advisory zámek (`ProductNoticeRepository.lockAgentDrafts`), souběžné běhy strop
nepřekročí.

## Zdroje

Seznam je v `tools/upozorneni/sources.json` (URL, formát a podmínky ověřené 2026-12-16, pole
`terms`). Moduly bez modelu v `tools/upozorneni/sources/`; strojový formát má přednost,
HTML jen tam, kde nic jiného není (jedna stránka výpisu denně, detail jen nové položky).

| Zdroj | Země | Formát | Pozn. |
|---|---|---|---|
| EU Safety Gate (RAPEX) | dle notifikující země | týdenní XML reporty | značka, model, čárové kódy, šarže, opatření strukturovaně; CC BY 4.0 |
| EU RASFF (spotřebitelé) | dle notifikující země | RSS | jen titulek (nebezpečí + potravina), bez EAN |
| lebensmittelwarnung.de | DE | RSS | EAN a šarže v textu |
| AGES Produktwarnungen | AT | HTML výpis | RSS ani API není |
| ČOI rizikové výrobky, SZPI, Potraviny na pranýři, hlavní hygienik, SVS | CZ | RSS | |
| SOI (obecný feed s předfiltrem), ŠVPS nevyhovujúce výrobky | SK | RSS | |
| UOKiK (ogłoszenia, powiadomienia przedsiębiorców) | PL | RSS | „kod EAN" v textu |
| GIS ostrzeżenia publiczne | PL | HTML výpis | RSS není |
| TN.cz (zpravodajství) | CZ | RSS | neúřední → vždy do fronty |
| výsledky testů (dTest, Stiftung Warentest, ÖKO-TEST, VKI, Which?, PL organizace) | dle organizace | web search modelu | max `KC_MAX_SEARCHES` (10) za běh, jen veřejné údaje + URL, vždy do fronty |

Prvotní načtení historie od `app.notice.backfill-since` (2026-01-01; agent ho může přebít
`KC_BACKFILL_SINCE`) jde po dávkách: Safety Gate `max_reports` reportů za běh, model nejvýš
`KC_MAX_ITEMS_PER_RUN` položek, zbytek čeká na serveru (`/items/pending`, backfill nepodléhá
oknu `pending-max-days`).

## AI a soukromí

Agent volá hostovaný model — výchozí **DeepSeek flash** přes Anthropic-kompatibilní API,
záloha Claude Haiku přes API nebo předplatné Pro, vždy přes Claude Code v headless režimu
(`claude -p`); přepnutí je jeden řádek `KC_LLM_PROFILE` (`tools/upozorneni/README.md`). To je
**vědomá výjimka** z `docs/ai.md`, „Proč lokálně", a platí jen proto, že do modelu jdou výhradně
**veřejné** položky ze zdrojů. Nic z `auth.*`, žádné ceny, účtenky, katalog ani texty uživatelů.
Párování se zbožím a „Týká se tvého zboží" počítá server, ne model. Podrobněji `docs/ai.md`,
„Upozornění ke zboží".
