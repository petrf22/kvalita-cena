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

## Zásady

- **AI nerozhoduje** (`docs/ai.md`, „AI nikdy nerozhoduje"). Agent zakládá jen návrh
  (`status = DRAFT`) a jeho vazby na zboží jsou jen návrh (`SUGGESTED`). Zveřejňuje
  a propojuje výhradně moderátor; při zveřejnění se nepotvrzené vazby zahodí.
- **Upozornění se týká zboží nebo řetězce, nikdy uživatele.** Žádné push notifikace —
  upozornění se ukáže tam, kam se uživatel sám podívá (detail, sken, účtenka, seznam).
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
  (zatím `cs`); v jiném jazyce appky se u něj uvede, v jakém jazyce je.
- **Sken / hledání podle EANu / zápis ceny:** má-li zboží HIGH, ukáže se upozornění hned nad
  výsledkem, ještě před otevřením detailu. HIGH smí mít jen `RECALL`, proto popisek „Staženo
  z prodeje" stačí odvodit z badge (ten druh nenese).
- **Účtenka:** souhrnný banner nad položkami („N položek má upozornění", u HIGH výzva
  zkontrolovat šarži) a upozornění u řádku. Na webu se skupina řádků s HIGH sama rozbalí, aby
  banner neposílal hledat do sbalené skupiny.
- **Seznam** `/notices` (web; mobil obrazovka „Upozornění" z úvodu záložky Hledat): filtr druhu
  a sentimentu, stránkování po 20. Na webu je odkaz v menu jen v širokém rozvržení — šestá
  položka spodní lišty by zkrátila popisky ostatních; na úzkém displeji vede na seznam karta
  z úvodu hledání.
- **Offline:** upozornění se do zařízení záměrně necachují — stažené (`WITHDRAWN`) upozornění
  má zmizet hned a stará kopie by ho dál ukazovala. Offline stav obrazovky to řekne. Výjimka:
  mobilní výsledek skenu drží odpověď v paměti procesu (`productLookupByCode`), takže do
  restartu appky může ukázat upozornění, které moderátor mezitím stáhl.

## Moderace

Web, `/moderation`, záložka „Upozornění" (mobil moderaci nemá, stejně jako zbytek moderace):

1. Fronta návrhů (`DRAFT`) od agenta i rozpracované vlastní.
2. Editor: druh, závažnost, titulek (≤ 120 znaků), text (≤ 800 znaků), zdroj (URL, název,
   datum), platnost, vazby — potvrdit / odebrat navržené, přidat zboží přes hledání, šarže,
   řetězec.
3. **Zveřejnit** — vyžaduje titulek, text, URL zdroje, aspoň jednu potvrzenou vazbu, která se veřejně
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
| `GET /candidates?ean=&q=&limit=` | kandidáti z katalogu: EAN (normalizovaný na GTIN-14) přesně, jinak podobnost názvu; s nimi seznam řetězců |
| `GET /recent?days=` | upozornění všech stavů za posledních N dní (deduplikace návrhů) |
| `POST /drafts` | založí `DRAFT` s vazbami `SUGGESTED`; zboží mimo katalog se zahodí, nikdy nepublikuje |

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

## Zdroje (fáze 2)

Seznam je v `tools/upozorneni/sources.json` (URL ověřené 2026-12-13). Primárně úřední — mají
šarže, data a jsou právně nejbezpečnější:

- Potraviny na pranýři (SZPI) — nevyhovující a nebezpečné potraviny,
- SZPI — aktuality (stažení oznámená prodejci),
- hlavní hygienik ČR — varování před nebezpečnými potravinami,
- Státní veterinární správa — tiskové zprávy (s předfiltrem, většina se netýká zboží).

Doplňkově zpravodajství (TN.cz) s předfiltrem klíčových slov — stažení, která úřady nehlásí
(dobrovolné stažení řetězcem), a zprávy o testech. **dTest a RASFF RSS nemají** — výsledky
testů zatím chodí jen přes zpravodajství (z dTestu jen fakt + odkaz, test sám je placený obsah).

## AI a soukromí

Agent volá hostované Claude API — to je **vědomá výjimka** z `docs/ai.md`, „Proč lokálně",
a platí jen proto, že do API jdou výhradně **veřejné** články a veřejný katalog (názvy, značky,
EAN kandidátů). Nic z `auth.*`, žádné ceny, účtenky ani texty uživatelů. Podrobněji
`docs/ai.md`, „Upozornění ke zboží".
