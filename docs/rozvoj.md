# Rozvojové požadavky

Tenhle dokument popisuje **cílový stav, ne implementaci** — stejně jako `docs/ai.md` v částech
za MVP (`docs/README.md`, „Terminologie fází" — jedna osa zralosti produktu napříč docs).
Účel je mít jedno místo pro nápady, které nemají zapadnout, než na ně dojde řada — ať se
neroztroušou po kódu nebo po hlavě jako poznámky bez kontextu. Nahrazuje dřívější odkaz na
samostatný plánovací soubor mimo repo, který přestal existovat (viz `CLAUDE.md`, „Přehled
projektu"). Všechno tady patří do stadia „další rozvoj" (po veřejné betě) — položky se
netřídí do vlastních podfází, jen podle toho, jak daleko má která rozmyšlený návrh:

- **NÁPAD** — zadání je jasné, návrh řešení ještě ne.
- **ROZHODNOUT** — návrh existuje, ale visí na něm otevřená otázka, kterou je potřeba zodpovědět
  před psaním kódu.
- **PLÁNOVÁNO** — návrh je hotový a implementovatelný, jen na něj ještě nedošla řada.
- **ČÁSTEČNĚ** — část už je v kódu, zbytek je v jednom z stavů výš.

Zařazení u jednotlivých položek je odhad k datu zápisu, ne závazný harmonogram.

## Název věrnostního programu u typu ceny (PLÁNOVÁNO)

**Zadání:** `PriceKind.CLUB_CARD` má dnes jeden obecný překlad („Klubová cena"). Každý řetězec
ale svůj věrnostní program pojmenovává jinak — Billa „Billa klub", Lidl „S aplikací", podobně
Kaufland a Albert. Cíl: při zápisu ceny u konkrétního obchodu se ve výběru druhu ceny místo
obecného textu nabídne název programu daného obchodu, aby bylo hned jasné, o jakou slevu jde.

Číselník `PriceKind` (`backend/src/main/java/cz/kvalitacena/db/entity/PriceKind.java`) se
**nemění** — žádná nová hodnota, žádná změna překladů (`frontend/public/i18n/*.json` klíče
`enum.priceKind.*`, `frontend/src/app/shared/enum-labels.ts` — `PRICE_KIND_KEYS`,
`SELECTABLE_PRICE_KINDS`, `mobile/.../ui/common/PriceKindLabels.kt`). Nový název je **override**
zobrazený vedle/místo dnešního popisku, ne nová položka číselníku — když chybí, zůstává dnešní
přeložený text jako fallback.

Kam název patří: **`core.retail_chain`** (`RetailChain.java` — dnes `name`, `slug`, `chainType`,
`country`, `website`), protože „Billa klub" platí pro celý řetězec, ne pro jednu provozovnu.
Nezávislé obchody bez řetězce (`Store.chain` nullable) by potřebovaly vlastní override na
`core.store`. Důležité: název programu **není překladový klíč** — je to konkrétní obchodní
značka, nepřekládá se, jen se vloží do UI jako data (`docs/lokalizace.md`, pravidlo že `{0}`/
`{{param}}` nese jen datovou hodnotu, nikdy přeložený kus věty).

API a UI: nové pole na GraphQL typu `Store`/`RetailChain`
(`backend/src/main/resources/graphql/schema.graphqls`, `type Store` — dnes už vrací
`chain: RetailChain`), které formulář zápisu ceny přečte a použije místo generického popisku
(web `features/price-entry`, `features/product-detail`; mobil `ui/price/PriceEntryScreen.kt`).

Kdo název vyplní: jde o úpravu existujícího obchodu/řetězce, takže přirozeně sedí do uživatelské
vrstvy (`core.store_user_edit`, `CatalogEditService.updateStore`, `docs/datovy-model.md` —
„Uživatelská vrstva nad globálními daty"). Klienti od 2026-08-29 nabízejí číselník řetězců
k výběru při zakládání/editaci obchodu (`Query.chains`, `docs/stav-implementace.md`) — vazba
`Store.chain` už tedy jde nastavit z UI. Samotný řetězec upravuje od 2026-12-22 jen správce
(`/admin/chains`, `docs/retezce.md`), takže „Billa klub" může být další pole tam;
uživatelská editace řetězce není. Druhá možnost je název dát jen na `core.store` a smířit se s tím,
že se zadává opakovaně za každou provozovnu jednoho řetězce.

Agregace se nemění — jde čistě o zobrazovací text, klíč agregátu zůstává `price_kind`.

První krok je hotový u účtenek: volba „Nakoupeno s věrnostní kartou <řetězec>?"
(`core.receipt.loyalty_card_used`, `docs/datovy-model.md`, „Účtenky") rozhodne, jestli se sleva
zapíše jako klubová, a popisek už nese název řetězce. Až bude mít řetězec název programu, patří
sem místo obecného „věrnostní kartou".

## Ruční druh ceny u jednotlivého řádku účtenky (NÁPAD)

Volba karty u účtenky platí pro všechny slevy na ní. Jenže i s kartou může být jedna ze
slev obyčejná akce pro všechny — pak se zapíše jako klubová. Řešení: u řádku se slevou nabídnout
přepnutí klubová/akční, které přebije volbu u účtenky (`core.receipt_line`, nový sloupec
vedle `price_kind_guess`, `ReceiptReviewService.discountKind`). Zatím se nedělá, dokud se
neukáže, že je to v praxi časté.

## Zboží, u kterého obchod nesmí dát klubovou cenu (NÁPAD)

**Zadání:** prý existuje zboží (rohlíky, chléb, máslo…), které nesmí být ve slevě jen pro
držitele karty. Pokud by to platilo, appka by u takového zboží neměla klubovou cenu zapsat
(nebo ji přepsat na akční), a pravidlo by se mohlo lišit podle země.

**Ověření pro ČR (2026-11-08):** takový předpis jsem nenašel. Novela zákona o ochraně
spotřebitele (účinná od 6. 1. 2023, § 12a — uvádění nejnižší ceny před slevou) se na věrnostní
programy výslovně nevztahuje a ČOI věrnostní ceny toleruje, pokud obchodník jasně řekne, která
cena platí pro členy a která pro ostatní. Pravidlo o uvádění slev má navíc výjimky pro
rychle se kazící potraviny, což se snadno splete se „zákazem klubové slevy na pečivo". Jiné země
regulují ceny základních potravin jinak (stropy cen v Maďarsku a Chorvatsku), ani tam jsem ale
zákaz cen jen pro členy nenašel. Zdroje: [MPO — Označování výrobků slevami](https://mpo.gov.cz/cz/ochrana-spotrebitele/prehledne-o-ochrane-spotrebitele/oznacovani-vyrobku-slevami--273320/),
[CHS Legal — Slevy nově II.](https://www.chslegal.eu/aktualne/detail/slevy-nove-ii-na-co-se-novela-nevztahuje-75/),
[Echo24 — Tesco a věrnostní kartičky](https://www.echo24.cz/a/HCjxr/zpravy-supermarkety-retezce-ceny-potravin-slevy-vernostni-karticky-tesco-clubcard-coi).

**Kdyby se to změnilo:** pravidlo podle země nad kategorií zboží (kategorie × země → zakázané
druhy ceny), uplatněné v `ReceiptReviewService.discountKind` a ve validaci ručního zápisu ceny.
Seznam patří do konfigurace nebo do číselníku, ne natvrdo do kódu. Do té doby se nic nedělá.

## Hledání podle kódu z váhy v obchodě (NÁPAD)

**Zadání:** zboží vážené v obchodě (maso, sýr z pultu, pečivo) nese štítek z váhy s kódem,
který vypadá jako EAN-13, ale má prefix s omezeným oběhem (20–29, případně 02/04). Hledání
zboží (`classifyCodeQuery`, web `shared/code-query.ts`, mobil `ui/common/CodeQuery.kt`) ho
zatím odmítne a pošle uživatele na hledání podle názvu.

**Proč to není hned:** kód platí jen v řetězci, který ho vytiskl, a jeho část nese cenu nebo
hmotnost konkrétního balení — dva balíčky téhož sýra mají jiný kód. Hledat by se muselo přes
`core.product_code` s `code_type = STORE_INTERNAL` a `chain_id` (u účtenky je řetězec známý,
`ProductCodeRepository.findStoreInternalProductId`), ale až po odříznutí proměnné části, jejíž
formát (kolik číslic je číslo zboží, kolik cena/hmotnost) se liší podle řetězce. Pravidla
formátu by patřila do konfigurace řetězce, ne natvrdo do kódu.

## Ceny předem z akčního letáku a časově omezená nabídka (ČÁSTEČNĚ)

**Stav (2026-12-20):** leták je hotový podle doporučení níž. Je to samostatný záznam
`core.price_announcement`, který do agregace ani do observací nevstupuje nikdy. Rozpoznává ho
hostovaný vision model, zveřejňuje moderátor. Zdroj pravdy je `docs/letaky.md`. Zbývá časově
omezená nabídka od majitele obchodu (ověřený provozovatel, odstavec níž) a srovnání oznámení
s observacemi z regálu, tedy jestli obchod akci dodržel.

**Zadání:** umožnit zadat akční ceny z letáku dopředu — leták obvykle platí týden (např. úterý
až pondělí) a obsahuje ceny, které ještě nezačaly platit. Uživatelé by je viděli předem, s
viditelnou platností „od–do". Příbuzný případ: majitel obchodu zadá platnost i u **běžné** ceny,
protože zboží je k mání jen v určitém čase (např. „příští středa 16:00, brambory a mrkev na
náměstí").

`core.price_observation` má `promo_valid_from`/`promo_valid_to` (`PriceObservation.java`), obě
zapojené v GraphQL schématu i v obou klientech — ale jen pro akci, která **už běží**:
`promo_valid_from` nesmí být v budoucnu, appka tedy zapisuje platnost ceny, kterou uživatel
VIDĚL v regále, ne cenu, která se teprve chystá (viz `docs/datovy-model.md`,
„`core.price_observation` — jádro celé aplikace"). Vypršelou akci pak `ProductGraphQlController`
při čtení vyřadí z aktuálních cen (`agg.price_current.promo_valid_to`), historie v grafu zůstává.

Zásadní rozdíl proti tomuhle modelu: `observed_at` znamená „kdy to uživatel VIDĚL", vždy
v minulosti nebo přítomnosti. Cena z letáku je naopak **oznámení budoucí platnosti** — potřeba
rozhodnout, jestli jde o `price_observation` s platností posunutou do budoucna, nebo o
samostatný typ záznamu (např. `core.price_announcement`). Doporučení k rozvaze: **oddělený
záznam**, protože do agregace (`agg.price_current`/`agg.price_daily`, vážený medián)
budoucí/neplatná cena vstoupit nesmí — nejčistší je, aby vůbec nebyla v tabulce, kterou
agregace čte, a překlopila se do `price_observation` (a tím do agregátu) až v den, kdy
platnost skutečně začne. Existující `promo_valid_from`/`promo_valid_to` na observaci se
tímhle nepoužijí znovu — mají už jasně vymezenou roli (platnost právě běžící akce) a
zavádět do nich druhý, časově opačný význam by matlo obě čtení.

Důvěryhodnost: leták je fakt vyhlášený obchodem, ne pozorování v regálu — jiný charakter důkazu
než `f_evid` z `docs/reputace.md`. Otevřená otázka: jak se taková cena váží a jak se pozná (a co
se stane), když obchod cenu z letáku v den akce nedodrží.

Časově omezená nabídka od majitele předpokládá **ověřeného provozovatele** — dnes jediná vazba
na provozovatele je nepovinné IČO (`Store.ico` + `ico_verified_at`, ověřované proti ARES), ne
skutečné přiřazení účtu k provozovně. Zapsat jako předpoklad k dořešení, ne jako hotovou věc.

Souvislost s lokálními dodavateli (`core.supplier`/`core.supplier_offer`,
`docs/datovy-model.md`, „Co ještě není implementováno") — „brambory na náměstí ve středu" je přesně
tenhle případ. Až se bude navrhovat jedno nebo druhé, řešit oba nápady společně, ať nevznikají
dvě podobné datové struktury vedle sebe.

## Načtení celé účtenky (ČÁSTEČNĚ)

**Stav (2026-09-30):** implementováno podle rozhodnutí níž — datový model
`docs/datovy-model.md`, „Účtenky", worker a prahy `docs/ai.md`, „Účtenky", soukromí
`docs/soukromi.md`, „Účtenky". Rozhodnuto:

- **zpracování jen lokálně** na PC provozovatele (Python worker + Ollama, vision model),
  s vyměnitelným enginem; cloud (např. Google Document AI) až s novou verzí souhlasu,
- **capture pipeline s OpenCV** podle odstavce níž, ruční spoušť jako záloha,
- **záměrně částečný sken se neřeší ořezem hlavičky** — hlavička nese obchod, adresu a čas,
  které appka potřebuje. Citlivé údaje (karta, věrnostní číslo, jméno pokladní) zakrývá
  uživatel **na zařízení** před odesláním (výchozí návrh: pás pod celkovou částkou), worker
  je jako druhou pojistku zahodí,
- **upozornění o zpracování** přes WorkManager + lokální notifikaci (bez GMS, bez e-mailu),
- **párování na mobilu i webu**, výsledek vytěžení je vždy návrh, cenu zapíše potvrzení.

Zbývá: leták jako druhý zdroj označení (otevřená otázka v „Mapování…" níž), `f_evid` ve
váze a cloudový engine.

**Stav (2026-11-05):** zveřejnit jde celou účtenku, i řádky, které uživatel nespároval — cena
se zapíše na „zboží z účtenky" a dopárovat ho jde kdykoli později (`docs/reputace.md`,
„Zboží z účtenky"). Kontrolní součet workeru řídí předvýběr řádků.

**Zadání:** naskenovat celou účtenku z obchodu a vytěžit z ní názvy zboží, ceny, slevy,
vnitroobchodní kódy, počty kusů, případně obchod a datum. Dvojí přínos: hromadné zadání/
aktualizace více cen najednou a uložení účtenky jako přehledu vlastního nákupu pro uživatele.
Zpracování přes lokálně nainstalovanou AI (Ollama na domácím PC, alespoň zpočátku) jako noční
fronta úloh — náročnost a nároky na grafickou kartu se ověří až v testovacím režimu.

Navazuje přímo na `docs/ai.md` (tabulka „Úlohy a jejich pořadí", řádek „OCR ceny z fotky",
a oddíl „Vazba na `f_evid`" — schéma má od začátku nést druh důkazu `RECEIPT_OCR` /
`PRICE_TAG_PHOTO`, ne jen odkaz na fotku). Celá účtenka je přirozené rozšíření týž úlohy z jedné
ceny na celý nákup najednou — nejde o novou architekturu.

Topologie zpracování se nevymýšlí znovu — použije se přesně to, co `docs/ai.md` už popisuje:
domácí PC jako **pull worker** přes HTTPS (žádný otevřený port, appka funguje beze změny, když
worker neběží), fronta vzorem `agg.recompute_queue` + `PriceAggregationService.processQueue()`,
verdikty do vlastního schématu `ai` mimo `core`/`agg`. Hardware (RTX 4060 Ti, 8 GB VRAM) a
licenční pravidlo pro modely (jen svobodné licence — Apache-2.0/MIT, tedy řada Qwen nebo
Mistral 7B, ne Gemma/Llama) platí beze změny, viz `docs/ai.md`, „Hardware a volba modelu".

**Sběr snímků na klientovi (capture pipeline) — jak se vyhnout obřím souborům.** Naivní panorama
(jeden dlouhý sešitý obrázek celé účtenky) by frontu zatěžoval zbytečně velkými soubory. Cílový
přístup: z kamery (CameraX) se v reálném čase vybírají jen ostré snímky (Laplacianova variance
rozostření — snímek pod prahovou hodnotou se zahodí), každý se detekcí hran a kontur (Canny +
`approxPolyDP` na čtyřúhelník) perspektivně narovná (`warpPerspective`) na přímý pohled, a nový
snímek se uloží jen tehdy, když se jeho spodní okraj posune o víc než ~60 % výšky proti poslednímu
uloženému (coverage tracking, ~40% překryv mezi snímky). Výsledkem je nejvýš pár desítek malých
ostrých výřezů (řádově stovky kB celkem), ne jeden obří soubor ani syrové video. UI dostane živou
zpětnou vazbu (rámeček na účtence, progress bar podle pokrytí), dokud sken sám neskončí. OpenCV
(BSD licence, `CLAUDE.md` — „Pouze svobodné licence") pro tohle stačí — **žádný OCR engine na
klientovi není potřeba**, rozpoznání textu dál dělá vision model na workeru podle topologie výš;
appka jen posílá malé narovnané výřezy místo syrového videa nebo panoramatu. Tím padá i dřívější
úvaha o ML Kitu (Google, vyžaduje GMS) vs. Tesseract pro on-device OCR pro dvě distribuce
appky (F-Droid/Play) — na klientovi žádné rozpoznávání textu neběží, takže se appka kvůli téhle
funkci nemusí ohýbat kvůli druhé licenci ani druhé závislosti jen pro jednu z variant.

Dlouhá účtenka se snímá déle, než bývá systémový limit zhasnutí displeje — obrazovka snímání
proto drží displej rozsvícený (`KeepScreenOn`, jen příznak okna) a nabízí svítilnu proti stínu
telefonu. Na světlé podložce, kde hrana papíru nemá kontrast, hledá detekce i pruh hustého
tisku; když účtenku 3 s nenajde, poradí a nabídne snímání podle pevného rámečku na displeji
(prahy `docs/ai.md`, „Snímání na klientovi").

Platí i „**AI nikdy nerozhoduje**" (`docs/ai.md`): vytěžení účtenky vytvoří **návrh k potvrzení
uživatelem**, model sám nezakládá `core.price_observation` ani nic jiného rovnou.

Vnitroobchodní kódy z účtenky nejsou globální identifikátor —
`core.product_code.code_type = STORE_INTERNAL` s povinným `chain_id`
(`docs/datovy-model.md`, „Vnitroobchodní kódy vs. globální EAN"). Párování řádku účtenky na
existující katalogové zboží (podle názvu, kódu, ceny) je hlavní otevřený problém — bez něj se
vytěžená data nedají spojit s tím, co appka už zná. Návrh mapovací tabulky je níž,
„Mapování obchodního označení zboží na katalogovou položku".

**Soukromí je tu jiná liga než dnešní fotky.** Účtenka nese čas, místo a celý obsah jednoho
nákupu konkrétního člověka — mnohem citlivější než fotka regálu, ze které `ImageProcessingService`
navíc dnes strhává EXIF (`docs/soukromi.md`). Uložení účtenky jako „mého nákupu" je nová
kategorie osobních dat a bude si žádat vlastní oddíl v `docs/soukromi.md` (výchozí viditelnost,
retence, vztah k pseudonymizaci po 180 dnech) — psát ho zároveň s návrhem téhle funkce, ne
dodatečně.

**Otevřená otázka: záměrně částečný sken** (rozhodnuto 2026-09-30, viz „Stav" výš — maskování
na zařízení, ne ořez hlavičky). Hlavička a patička účtenky nesou údaje, které jde
spojit s konkrétním člověkem a jeho nákupem — adresa/IČO provozovny + přesný čas nákupu
prakticky identifikují zákazníka, k tomu často poslední čtyřčíslí platební karty nebo číslo
věrnostní karty. Appka pro cenová data potřebuje jen blok s řádky položek (název, cena,
množství). Záměr do budoucna: capture pipeline výše by měla cíleně sbírat jen tenhle blok, ne
hlavičku/patičku, takže nejcitlivější údaje se na server v ideálním případě vůbec nedostanou.
Konkrétní mechanismus (oříznutí podle pozice v obraze, ruční vymezení oblasti uživatelem, nebo
worker, který citlivé řádky rozpozná a zahodí ještě před uložením) není rozhodnutý — k dořešení
spolu s oddílem v `docs/soukromi.md` zmíněným výš.

## Elektronické účtenky: co zbývá (PLÁNOVÁNO)

Web čte PDF z Rohlik.cz přímo v prohlížeči (`docs/stav-implementace.md`, „Účtenky"). Dál:

- **Ověřit pravidla na dalších dokladech** — se slevou, vratkou, zálohou a zalomeným názvem.
  Dnešní doklad slevy neoznačuje, zboží v akci by se zapsalo s běžnou cenou; formulář na to jen
  upozorní. Skutečné řešení je „Ruční druh ceny u jednotlivého řádku účtenky" výš.
- **Další e-shopy** — nový parser do `electronic/electronic-receipt.ts` podle IČO dodavatele
  a migrace s obchodem „Online".
- **Čtení PDF v mobilu** — výběr a sdílení souboru do appky. Systémové čtení textu z PDF je až od
  Androidu 15, pro starší je potřeba knihovna; parser musí projít stejnými testovacími daty.
- **Kategorie nového zboží** — navrhuje ji jen worker, který e-účtenku nedostane, takže nové
  zboží může skončit v „Nezařazeno".

## Mapování obchodního označení zboží na katalogovou položku (ČÁSTEČNĚ)

**Stav (2026-09-30):** `core.product_store_label` implementované přesně podle návrhu níž,
zatím jen s účtenkou jako zdrojem. Rozhodnuto: kaskáda kroky 1–2 dají řádku stav `SUGGESTED`
(předem zaškrtnutý, ale cenu zapíše až potvrzení — `docs/ai.md`), krok 3 je našeptávač
`receiptLineSuggestions`, krok 4 nové zboží s předvyplněným názvem z účtenky. Import
z účtenky duplicitní řádky **přeskočí a nahlásí** (`receipt_line.skip_reason`), každý řádek
ve vlastním savepointu. **Pozdější párování:** když se označení aktivuje, server nespárované
řádky ostatních účtenek (mladší 180 dní) se shodným označením v rozsahu přepne na
`SUGGESTED` a vlastník dostane upozornění — cenu nezapisuje za něj. Detail zboží má kartu
„Názvy na účtenkách". Otevřené zůstává leták.

**Stav (2026-11-02):** přibyly tři věci.

- **Čitelný název řádku.** Worker posílá `labelDisplay` („ROHLÍK43GR" → „Rohlík 43g") ze
  slovníku, pravidel a hlídaného modelu (`docs/ai.md`, „Účtenky"). Používá se pro zobrazení,
  hledání a předvyplnění nového zboží. Mapování se dál učí podle syrového tisku.
- **Krok 3a: odhad (`match_source = FUZZY`).** Když nesedí kód ani naučené označení, server
  zkusí jednoznačnou podobnost čitelného názvu se zbožím v rozsahu prodejny (prahy
  `auto-match-*`, `docs/ai.md`). Musí sedět i gramáž a zboží nesmí mít jiný EAN. Řádek dostane
  `SUGGESTED`, ale klient ho ukáže jako „odhad" a **nezaškrtne předem**. Naučené označení
  odhad u jiných účtenek přebije (`suggestUnmatched`).
- **Mapování provozovatelem** (`tools/uctenky/curate.py`, `/api/curator/**`, token
  `LABEL_CURATOR`). Provozovatel vidí nespárovaná označení seskupená podle řetězce, opraví
  čitelný název nebo zkratku do slovníku v gitu a spáruje označení se zbožím.
  - Takové mapování (`product_store_label.source = OPERATOR`) platí **hned**, bez potvrzeného
    řádku. Je to vědomá výjimka z pravidla níž: dělá ho člověk, který katalog spravuje, a cenu
    dál zapisuje jen potvrzení vlastníka účtenky.
  - Přepsat existující mapování jde jen výslovně (`replace`). Tím je zodpovězená otevřená
    otázka „kdo opravuje špatné mapování": provozovatel přes `curate.py`.
  - Uživatelský hlas pro jiné zboží mapování nepřepíše, stejně jako dnes u mapování od
    uživatelů.

**Stav (2026-11-03):** cílem je, aby uživatel ručně řešil jen řádky, na které appka sama
nestačí.

- **EAN bez obchodu.** Krok 1 páruje globální EAN i u účtenky bez známého obchodu.
- **Návrh z Open Food Facts.** EAN, který zná jen OFF, dá návrh `match_source = OFF` bez zboží
  a zboží se založí potvrzením řádku (`docs/ai.md`, „Účtenky").
- **Předvyplnění nového zboží.** Formulář dostane kategorii a gramáž z řádku, ze shody
  podobného zboží v katalogu, nebo z návrhu lokálního modelu.
- **Revize podle toho, co je potřeba.** Řádky jsou ve skupinách, klik nebo ťuknutí na řádek
  otevře panel s výchozí akcí a průvodce „Doplnit nerozpoznané" projde jen to, co potřebuje
  člověka.

Naučené jméno z účtenky (krok 2) platí po prvním potvrzení (`label-confirmations = 1`), ale
jen v rozsahu řetězce. Bez potvrzeného nebo navrženého obchodu se proto nepoužije.

**Zadání:** účtenka i akční leták mluví názvoslovím obchodu, ne katalogu — na účtence je
`ROHLIK TUZ 43G`, ne EAN a ne „Rohlík tukový 43 g". EAN na účtence prakticky nikdy není, takže
bez mostu mezi obchodním označením a katalogovou položkou se z vytěžené účtenky nedá udělat
cenový zápis. Cíl: co bylo v Bille jednou spárované, spáruje se příště samo a cena z účtenky
spadne do `core.price_observation` úplně stejně, jako by ji člověk zapsal z webu nebo mobilu.
Tohle je ta „hlavní otevřená otázka" z oddílu „Načtení celé účtenky" výš — návrh k ní patří sem.

**Tři stavební kameny, které v modelu už jsou, a proč ani jeden sám nestačí:**

- `core.product_code` s `code_type = STORE_INTERNAL` a povinným `chain_id`
  (`docs/datovy-model.md`, „Vnitroobchodní kódy vs. globální EAN") — přesné a jednoznačné, ale
  funguje jen tehdy, když účtenka kód vytiskne. Spousta účtenek tiskne jen název, případně kód
  jiný než ten z cenovky.
- `core.product_alias` + `core.product_alias_confirmation` (`docs/datovy-model.md`, „Varianty
  názvu jsou oddělené") — správný vzor učení (vzniká jen spolu s úspěšným zápisem ceny,
  komunitní práh, anonym nepřispívá), ale alias je **globální pro produkt a bez rozsahu**, míří
  do veřejného našeptávače a jeho unikátnost `(product_id, name)` je obrácená, než párování
  potřebuje. Zkratky z účtenky (`ROHLIK TUZ 43G`, `JOG.BIL.SELSKY`) do našeptávače nepatří —
  jsou to interní zkratky jednoho řetězce, ne názvy, které by kdokoli psal do hledání.
- `core.product.catalog_scope` (`CHAIN`/`STORE`, `docs/datovy-model.md`, „Identita bezkódového
  zboží je lokální k prodejci") — správný tvar rozsahu, ale platí jen pro bezkódové druhové
  položky. Řádek účtenky s Coca-Colou míří na `GLOBAL` položku s EANem, a přesto potřebuje
  označení vázané na řetězec.

**Návrh: `core.product_store_label`** — samostatná mapovací tabulka, ne další význam naroubovaný
na alias:

- `product_id` (FK na katalogovou položku, ne na kód — EAN je jen jeden z identifikátorů zboží
  a mapování musí přežít `mergeProducts`), `label` (text tak, jak ho obchod tiskne),
  `label_norm` (`core.norm_text`, `docs/datovy-model.md`),
- rozsah přesně vzorem `chk_product_catalog_scope`: právě jeden z `chain_id`/`store_id` —
  řetězec tiskne stejné zkratky ve všech provozovnách, nezávislý obchod potřebuje vlastní,
- unikátnost `(label_norm, COALESCE(chain_id,0), COALESCE(store_id,0))` jako raw SQL index
  (týž důvod pro `COALESCE` jako u `uq_product_code_code_type_chain`). **Směr je opačný než
  u aliasu:** párování jde označení → zboží, takže jedno označení smí v jednom rozsahu ukazovat
  nejvýš na jednu položku. Dvě položky hlásící se ke stejné zkratce v témže řetězci nejsou
  legitimní stav, ale případ pro moderaci (typicky duplicita ke sloučení),
- `status` `PENDING`/`ACTIVE` + `core.product_store_label_confirmation` přesně vzorem aliasu
  (práh `app.catalog.label-confirmations`, jeden účet jeden hlas, `user_id` nulované po 180
  dnech — `docs/soukromi.md`),
- `last_seen_at` — když řetězec zboží přejmenuje, staré označení nezmizí, jen přestane chodit;
  bez téhle značky nejde poznat mrtvé mapování od živého.

**Kaskáda párování jednoho řádku** (první, co sedne, vyhrává):

1. vnitroobchodní kód z řádku → `core.product_code` (`STORE_INTERNAL` + `chain_id`) — jistota,
2. přesná shoda `label_norm` v rozsahu (nejdřív provozovna, pak řetězec) → mapovací tabulka,
3a. jednoznačná podobnost čitelného názvu → odhad `FUZZY` (od 2026-11, viz „Stav" výš),
3. podobnost přes `pg_trgm` proti označením v rozsahu, pak proti `core.product_alias` a názvu
   zboží — stejné skóre jako `productSuggestions` (maximum ze `similarity`/`word_similarity`,
   `docs/stav-implementace.md`),
4. nic → nová položka běžnou cestou (`DRAFT`, `catalog_scope` podle obchodu z účtenky —
   `docs/reputace.md`, „Zboží bez čárového kódu").

Kroky 1–2 jsou strojově jisté, 3–4 jsou **návrh k potvrzení člověkem** (`docs/ai.md`, „AI nikdy
nerozhoduje"). Nové mapování se učí jen z potvrzeného řádku, který skutečně vedl k zápisu ceny —
tytéž podmínky jako u aliasu. Jinak by šlo mapovací tabulku zaplevelit nahráním libovolného
obrázku.

**Co se nesmí zapomenout:**

- `mergeProducts` dnes přesouvá observace, recenze, média, patche, kódy i aliasy
  (`docs/datovy-model.md`) — mapování musí do stejného výčtu, včetně řešení unikátní kolize ve
  prospěch cíle. Bez toho by sloučení duplicity rozbilo párování, které předtím fungovalo.
- **Dávková sémantika `submitObservations` na účtenku nesedí.** Dnes kolize jediného druhu ceny
  shodí celou dávku, protože dávka = jedna cenovka a uživatel má jeden formulář
  (`docs/datovy-model.md`). Účtenka je ale čtyřicet položek a stačí, aby jednu z nich týž člověk
  týž den zapsal ručně, a `uq_price_observation_submitter_kind_per_day` shodí celý import.
  Rozhodnout, jestli import z účtenky duplicitní řádky přeskočí a nahlásí (doporučení), nebo
  půjdou řádky jako samostatné dávky.
- **Množství na účtence není gramáž balení.** `net_content_base` je snapshot z katalogu
  (`docs/datovy-model.md`), kdežto `0,432 kg × 89,90 = 38,84` na řádku váhového zboží říká,
  kolik toho člověk koupil. Zapsat se má jednotková cena (`quantityBasis = PER_KG`), nikdy
  zaplacená částka jako cena zboží — nejpravděpodobnější tichá chyba celé funkce.
- **Druh ceny je na účtence rozhozený přes víc řádků** — sleva bývá vlastní řádek pod položkou
  a klubová cena je klubová jen tehdy, když u nákupu byla použita karta. Mapování řádků na
  `price_kind` je součást vytěžení, ne až zápisu, a je zároveň soukromostní vstup (že u nákupu
  byla karta, je údaj o člověku — `docs/soukromi.md` a „záměrně částečný sken" výš).

**Otevřené otázky:** rozlišovat u označení, odkud se naučilo (účtenka vs. leták)? Zkratky
z účtenky a marketingové názvy z letáku jsou jiný slovník a jeden jmenný prostor pro obojí může
párovat nesmysly — sloučit je do jednoho pole se nedoporučuje, ale rozhodnout se má až podle
skutečných dat z testovacího provozu. Otázka, kdo smí mapování opravit, když se naučí špatně,
je od 2026-11 vyřešená: provozovatel přes `curate.py` s `replace` (viz „Stav" výš).

## Zdroj ceny: kanál klienta vs. druh důkazu (ČÁSTEČNĚ)

**Stav:** sloupec už existuje — `core.price_observation.source` (`ObservationSource`:
`MOBILE`/`WEB`/`IMPORT`), plní ho server v `ObservationGraphQlController.resolveSource()` podle
hlavičky `X-Client-Kind`. **Nikdo ho ale zatím nečte:** není v GraphQL schématu, nevstupuje do
`PriceAggregationService.weightFor()` ani se nikde nezobrazuje. Hodnota `IMPORT` dnes nevzniká
vůbec — je rezervovaná pro budoucí hromadný import, ne pro účtenky.

**Oddělené vstupní metody pro každý zdroj (`setPriceWeb`, `setPriceMobile`, …) se
nedoporučují** — zdroj má i dál vyplňovat server:

- kanál se dnes odvozuje z hlavičky, ne z toho, co klient tvrdí. Kdyby o zdroji rozhodovalo
  jméno zavolané mutace, byl by údaj sebedeklarovaný — a u druhu důkazu (níž) je to rovnou
  bezpečnostní rozdíl, protože důkaz je násobič váhy (`docs/reputace.md`).
- `PriceObservationService.submit()` drží validace, jednu transakci a jednu položku
  `agg.recompute_queue` na celou dávku. N mutací = N kopií téhle logiky, které se časem rozejdou.
- číselník roste líp než API: přidat hodnotu do enumu je migrace, přidat mutaci je změna
  kontraktu pro oba klienty i pro `graphql-codegen`.

**Co doplnit místo toho: druhou osu, ne další hodnoty do jedné.** „Z mobilu" a „z účtenky"
nejsou alternativy — účtenka vyfocená telefonem je obojí. Kdyby `RECEIPT` přibylo do
`ObservationSource`, přestala by jít hodnota odvodit z hlavičky a ztratila by se informace,
který klient zápis poslal:

- `source` = **kanál** (`MOBILE`/`WEB`/`IMPORT`) — kdo záznam poslal; odvozuje server, beze změny,
- `evidence_kind` = **na čem cena stojí** (`NONE`/`PRICE_TAG_PHOTO`/`RECEIPT_OCR`/`RECEIPT_CLIENT`/`LEAFLET`).

Druhá osa není nový nápad — je to přesně ten sloupec, který si `docs/ai.md` („Vazba na
`f_evid`") rezervuje a který `f_evid` (1,30 účtenka+OCR / 1,15 foto cedulky / 1,00 bez důkazu,
`docs/reputace.md`) potřebuje, aby se rozlišení nedopisovalo pozdější migrací. Účtenka a leták
do něj jen přidají hodnoty.

**Druh důkazu určuje server podle skutečně připojeného artefaktu** (fotka v `core.media`,
dokončená úloha vytěžení ve schématu `ai`), ne klient v inputu. Klient, který si napíše
`RECEIPT_OCR` bez účtenky, by si sám zvedl váhu vlastních zápisů — to není zobrazovací údaj,
ale reputační útok.

**Leták je zvláštní případ — rozhodnuto 2026-12-20 (`docs/letaky.md`): `LEAFLET` do
`evidence_kind` nepatří, je to `core.price_announcement.origin`.** Leták není důkaz o ceně v regálu, ale oznámení o budoucí platnosti. Pokud ceny z letáku
skončí jako samostatný `core.price_announcement` (doporučení tamtéž), nepatří `LEAFLET` do
`evidence_kind` vůbec — je to původ jiného typu záznamu. Řešit obojí najednou, ať nevznikne
hodnota enumu, kterou pak nemá kdo nastavit.

**Zobrazení:** „cena z účtenky" je užitečná informace o důvěryhodnosti a patří do API i UI.
`source` (z jakého zařízení zápis přišel) je naopak údaj o člověku, ne o ceně — nechat ho
interní, konzistentně s tím, že se autor cenového zápisu veřejně neukazuje vůbec
(`docs/soukromi.md`).

## Rozšíření číselníku kategorií zboží (ČÁSTEČNĚ)

**Stav:** startovní sada 24 kategorií (`2026-08-19/01-category-seed.yaml`) byla nahrazena
plným stromem pro běžný supermarket — `2026-08-20/01-category-tree.yaml`, ~106 položek, šest
kořenů (Potraviny/Nápoje/Drogerie a kosmetika/Domácnost/Dětské zboží/Chovatelské potřeby), max
tři úrovně hloubky, `core.category_i18n` doplněná pro všechny čtyři jazyky mimo češtinu (sk/en/
pl/de). Klienti staví hierarchický výběr (`nz-tree-select` na webu, `SearchableDropdown` nad
`CategoryTree.kt` na mobilu) místo dřívějšího plochého seznamu — viz `docs/lokalizace.md`,
„Kategorie". Zdroj taxonomie je vlastní strom tvarovaný jako supermarket, ne import CPV/CZ-CPA
(úřednické názvy, jiné členění, atribuční povinnost — zvažováno a zamítnuto při návrhu).

**Co je hotové:** `searchProducts` od `2026-08-26/03-product-name-norm-fts.yaml` hledá ZÁROVEŇ
v názvu zboží a v číselníku kategorií — dotaz „mléko" najde i zboží, které to slovo v názvu
nemá, ale je zařazené v kategorii Mléko (nebo jejím podstromu, `core.category.path` prefix
přes hranici `/`, viz `ProductSearchRepositoryImpl` CTE `cat_hit`/`cat_scope`). Kategorie se
matchuje pod lokalizovaným názvem (`core.category_i18n`, fallback `core.category.name`, stejný
zdroj jako `@BatchMapping Category.name`) plus jazykově neutrální `slug`. Vedle toho existuje
i explicitní filtr `searchProducts(categoryId: ID)` — AND nad textovou shodou, bere taky celý
podstrom, neplatné id vrací `CATEGORY_NOT_FOUND` (fixní číselník, ne tiché prázdno jako
u `storeId`/`city`). UI na obou klientech znovupoužívá existující strom (web `nz-tree-select`
+ `buildCategoryTree`, mobil `SearchableDropdown` + `categoryChoicesFor`/`CategoryTree.kt`) —
stejné komponenty jako ve formuláři zboží. Fulltext nad názvem zboží se při té příležitosti
sjednotil s `core.norm_text` (nový `idx_product_name_norm_fts`, starý `idx_product_name_fts`
zrušen), aby „mleko" bez diakritiky našlo „Mléko" stejně spolehlivě jako kategorii.

**Co zůstává:**

- Fasety (`SearchFacets`) se kategorií nerozšiřují — klienti berou číselník z existující
  `Query.categories` (fixní kurátorský strom, ne datově odvozený seznam jako `stores`/`cities`,
  a strom potřebuje i rodiče bez zboží, aby šel poskládat).
- Bez zadaného textu filtr kategorie nic nevrátí (žádný „browse" režim) — chová se stejně jako
  filtr obchod/město.
- `searchFacets(query: String)` argument je pořád ignorovaný (fasety se nefiltrují dotazem).
- **Zadní vrátka pro oficiální kódy** (CPV/CZ-CPA/UNSPSC) zůstávají otevřená, ne implementovaná
  — až bude skutečná potřeba interoperability, jde o samostatnou tabulku
  `core.category_external_code (category_id, scheme, code)` + entita/repozitář + volitelné pole
  na GraphQL `Category` přes stejný `@BatchMapping` vzor jako `categoryName`. Tabulka, ne sloupec
  na `core.category` — jedna nákupní kategorie typicky odpovídá VÍC kódům cizího číselníku (jiné
  členění), 1:1 sloupec by to nedokázal vyjádřit. Klienti by se měnit nemuseli vůbec.
- Číselník je pořád fixní, kurátorský — `createCategory` mutace v GraphQL schématu záměrně
  neexistuje (na rozdíl od zboží/obchodu, které si uživatelé zakládají sami). Další rozšíření
  jde stejnou cestou jako vznik obou sad výš: doplnit řádky do `category.csv`/
  `category-i18n.csv` (`backend/.../db/changelog/2026-08-20/`) a přidat další Liquibase
  changeset ve stejném vzoru — `CategorySeedIntegrationTest` (Testcontainers) hlídá konzistenci
  (`path` odpovídá řetězci rodičů, každá kategorie má překlad pro každý podporovaný jazyk mimo
  češtinu). Otevřená otázka: až narostou requesty od uživatelů na chybějící kategorii (přes
  nahlášení nebo jinak), jestli se přidávání zpřístupní nějakým lehkým UI pro moderátora
  (`ModerationService`, `docs/reputace.md` — „Moderace"), nebo zůstane čistě ruční
  CSV/migrace jako dnes.

## Údaje z etikety: nutriční hodnoty, složení, alergeny (ČÁSTEČNĚ — aditiva hotová, zbytek ROZHODNOUT)

**Zadání:** appka dnes o zboží ví jen to, co potřebuje k ceně — název, značka, kategorie,
gramáž/objem, kusů v balení, čárový kód. Nic z etikety (nutriční tabulka, složení, alergeny)
v datovém modelu není. Cíl je posunout appku od „kolik to stojí" k „co v tom je", v duchu mise
(`CLAUDE.md`, „Přehled projektu" — „kvalita a lokálnost, ne jen cena").

**Co je hotové:** aditiva (E-čka) jako odkazy z OFF `additives_tags` (`off.product`,
`ProductGraphQlController.externalLinksFor`, `docs/stav-implementace.md`) — čistě čtecí, beze
změny klientů, karta „Další informace" odkazy renderuje generickým cyklem. Od 2026-09 navíc
fotka etikety ví, v jakém jazyce je (`core.media.lang`, `off.product_image` s druhem
`INGREDIENTS`, viz `docs/lokalizace.md`) — bez toho by čtení složení nemělo jak vybrat slovník
alergenů. Zbytek níž je cílový stav, ne implementace — žádná migrace, žádné API pole, žádný kód.

**Co sem NEPATŘÍ, ač to vypadá příbuzně: varianty obalu podle země.** Jazyk názvu/fotky
(hotovo) říká, v jakém jazyce je text; varianta obalu by řešila, že se totéž zboží prodává
v různých zemích s jiným složením nebo gramáží pod stejným EANem. To je jiná osa (země, ne
jazyk) a znamenala by rozštěpit identitu zboží, ne přidat překlad — stav NÁPAD, bez zadání.

Rozděleno na dva kroky, protože každý řeší jiný problém — nejde o obecnou osu fází výš, jen o
pořadí uvnitř týhle jedné položky:

- **Krok A — čtení z OFF.** Pokrývá drtivou většinu balených potravin, nulové riziko ODbL, žádná
  nová editační obrazovka.
- **Krok B — vlastní vrstva.** Pro zboží, které OFF nezná (lokální pekárna, řeznictví) a pro
  opravy chyb v OFF.

**Kam data patří (krok A, vrstva OFF):** rozšíření `off.product` o ploché whitelistované
sloupce — `energy_kcal_100g`, `fat_100g`, `saturated_fat_100g`, `carbohydrates_100g`,
`sugars_100g`, `proteins_100g`, `salt_100g`, `fiber_100g` (NUMERIC), `ingredients_text` (TEXT),
`allergens_tags` (TEXT[]), stejným vzorem jako `additives_tags` výš. OFF `nutriments` je vnořený
objekt s desítkami klíčů — ukládat ho jako JSONB by porušilo dnešní vzor „plochá whitelistovaná
podmnožina, ne syrová kopie odpovědi" (`docs/datovy-model.md`, „Oddělení schémat kvůli ODbL");
`OpenFoodFactsApiClient.ApiProduct` proto dostane vnořený record a vybere z něj jen tyhle klíče.
Čtení skládá `ProductOverlayService` stejným pořadím jako dnes gramáž — komunitní základ → OFF →
osobní patch, vždy na detached kopii. Žádná hodnota z `off.*` se nekopíruje do `core.*`.

**Kam data patří (krok B, vlastní vrstva):** `core.product_nutrition` (PK `product_id`, tytéž
sloupce). Vlastní tabulka, ne sloupce na `core.product` — je jich ~10, vyplněné je bude mít
zlomek zboží, a `core.product` je horká tabulka čtená při každém hledání. Vlastní `data_origin`
na `core.product_nutrition`, ne spoléhat na ten na `core.product` — zboží může mít vlastní název
(`OWN`) a přitom nutrienty opsané z OFF (`OFF_DERIVED`).

**Otevřená otázka — seznamy v patch tabulce:** nutrienty a `ingredients_text` jsou skaláry, do
`core.product_nutrition_user_edit` sednou přesně dnešním vzorem uživatelské vrstvy
(`docs/datovy-model.md`, „Uživatelská vrstva nad globálními daty" — nullable zrcadla +
`cleared_fields`). **Alergeny jsou seznam** a do skalárního patche se nevejdou. Návrh k
ověření: uložit je jako `TEXT[]` a patchovat celý seznam najednou (nahradit, ne slučovat) —
`NULL` znamená nezměněno, zápis do `cleared_fields` znamená „uživatel tvrdí, že tam žádné
nejsou". Bez `cleared_fields` by nešlo odlišit „žádný alergen" (informace) od „nikdo nezadal"
(prázdno) — přesně ten problém, kvůli kterému `cleared_fields` vzniklo.

**Číselník alergenů:** `core.allergen` + `core.allergen_i18n`, stejný vzor jako
`core.category_i18n` (`docs/lokalizace.md`, „Kategorie: `core.category_i18n`, ne klíče v
bundlech") — 14 zákonných alergenů EU je sice fixní seznam, kde by klíče v bundlech obstály, ale
konzistence s aditivy (`core.additive`/`core.additive_i18n`, otevřené jako zadní vrátka v
podobném duchu jako „Zadní vrátka pro oficiální kódy" u kategorií výš) mluví pro stejný
mechanismus.

**Dopad na klienty:** editační formulář zboží v duálním režimu založení/úprava už existuje
(`frontend/src/app/features/product-form/product-form.ts` `product = input<Product | null>(null)`
+ `effect()`, otevřený z detailu; `mobile/.../ui/product/ProductFormScreen.kt` s volitelným
`productId`, otevřený z `ui/detail/ProductDetailScreen.kt`) — stejný vzor jako dřívější inline
editace obchodu (`shared/store-form.ts`/`StoreFormScreen.kt`). Dnes edituje jen pole, která
`UpdateProductInput` umí (název, značka, kategorie, gramáž/objem, kusů v balení, váhové zboží);
Krok B na něj nutrienty/alergeny/etiketu jen doplní — nejde o novou obrazovku. Krok A (jen čtení
z OFF) klienty nutí míň — nová karta na detailu (`productDetailFieldsFragment`/
`PRODUCT_DETAIL_FIELDS`) a i18n × 5 jazyků, žádná editace.

**Odpovědnost za alergeny — rozhodnout před spuštěním, ne až se to stane.** Alergeny jsou
zdravotní údaj, ne cena. Chybná cena mrzí; chybné „neobsahuje lepek" je jiná třída rizika než
cokoli, co appka dnes nese, a `docs/podminky-uziti.md` §9 (bez záruky) na to samo nestačí.
Otevřené otázky k rozhodnutí: zobrazovat alergeny jen z OFF, nebo i z uživatelského zadání (a
pokud ano, vždy viditelně označené „zadal uživatel, ověř na obalu")? A hlavně — nikdy nezobrazovat
negativní tvrzení („neobsahuje lepek") na základě prázdného seznamu, jen „neuvedeno": prázdno
není důkaz nepřítomnosti. Patří sem i odstavec do `docs/podminky-uziti.md` §8/§9.

**Vazba na fotku etikety a lokální AI:** `core.media.photo_kind = LABEL` (formulář nového zboží,
`docs/ai.md`) je zamýšlený budoucí vstup pro čtení složení/textu z etikety — pro zboží, které OFF
nezná, pravděpodobně jediná praktická cesta k nutričním datům bez ODbL zátěže (fotka etikety je
vlastní data, ne cizí). Navazuje na `docs/ai.md`, „Úlohy a jejich pořadí" jako další úloha,
stejnou infrastrukturou (fronta vzorem `agg.recompute_queue`, verdikty do schématu `ai`, AI nikdy
nerozhoduje sama — jen předvyplní formulář, potvrzuje člověk).

Agregace, ceny ani reputace se tímhle nedotknou vůbec — údaje z etikety jsou atribut katalogu, ne
vstup do váženého mediánu.

## Nákup podle receptu nebo seznamu (NÁPAD)

**Zadání:** uživatel vybere recept (způsob zadávání receptů zatím nevymyšlen) nebo vlastní
seznam a appka z něj sestaví nákupní seznam zboží. Nad seznamem dvě možné optimalizace:
appka doporučí **jeden obchod**, kde vyjde nákup celkově nejlevněji s ohledem na kvalitu (ne jen
cenu), nebo vypíše **obchody v okolí**, kde je které zboží ze seznamu nejlevnější.

Data pro obě optimalizace ve velké míře už existují: `agg.price_current` (aktuální cena na
provozovnu, měna součástí primárního klíče), `nearbyStores` (`cube`/`earthdistance`,
`docs/datovy-model.md`) a hodnocení kvality hvězdičkami 1–5 (`core.product_review`,
`ProductReviewService`). Nová je hlavně doména receptů/seznamů a **párování ingredience na
konkrétní zboží** (recept říká „500 g mouky", ne EAN nebo konkrétní produkt) — tohle je jádro
práce, výpočet nejlevnější kombinace je až druhý krok.

Bezkódové druhové položky (`DRAFT`/`isGeneric`, `ProductCatalogService`, `docs/reputace.md` —
„Zboží bez čárového kódu") jsou pravděpodobný most mezi obecnou ingrediencí a konkrétním zbožím
v katalogu — zapsat jako hypotézu k ověření, až se bude tahle funkce navrhovat.

Optimalizace „jeden obchod" musí umět chybějící položku (obchod má v katalogu jen 8 z 10 věcí ze
seznamu) — otevřená otázka, jestli takový obchod z výběru vyřadit, nebo ho penalizovat a přesto
nabídnout.

Kvalita jako součást výběru vedle ceny je přímo v duchu mise projektu („kvalita a lokálnost, ne
jen cena", `CLAUDE.md`, „Přehled projektu") — konkrétní vzorec kombinace ceny a kvality patří
sem do tohohle dokumentu, až vznikne, ne jako konstanty rozeseté po kódu (stejné pravidlo jako
u prahů v `docs/reputace.md`).

Nákupní seznam je záměr konkrétního uživatele, ne veřejný fakt o ceně — patří mezi soukromá data
uživatele (výchozí neveřejné), nikdy do veřejné vrstvy nad katalogem; při návrhu ověřit proti
`docs/soukromi.md`.

Souběh se „Strojovým přístupem k datům přes MCP server" níž: párování obecné ingredience na
konkrétní zboží a výběr nejlevnějšího obchodu je přesně to, co by přes MCP zvládl asistent
u uživatele, aniž by v appce vznikla doména receptů. Není to náhrada téhle položky — appka
by pořád neuměla nákupní seznam sama — ale je to levnější první ověření, jestli o funkci
vůbec někdo stojí.

## Překlad názvu zboží (NÁPAD)

**Zadání (2026-12):** uživatel s českou appkou na Slovensku naskenuje slovenské zboží. Dnes
může slovenský název převzít tlačítkem „Převzít název" a upravit ho (`docs/lokalizace.md`).
Nabídka přepnout zemi je hotová podle mobilní sítě
(`docs/lokalizace.md`, „Země mobilní sítě"). Zbývá:

- **Překlad názvu.** ML Kit Translate nepřipadá v úvahu, protože je proprietární (pravidlo
  svobodných licencí v kořenovém `CLAUDE.md`). Obecné systémové API pro překlad Android nemá.
  Zbývá `Intent.ACTION_PROCESS_TEXT` do nainstalované překladové appky, která vrátí
  `EXTRA_PROCESS_TEXT`. Funguje jen tam, kde taková appka je, takže tlačítko se bez ní skryje.
  Na webu jen odkaz ven, nebo nic.

## Nápověda k polím při zadání nového zboží (PLÁNOVÁNO)

**Zadání:** popsat, co konkrétně patřit do jednotlivých políček formuláře zadání nového zboží —
dnešní labely samy o sobě nemusí stačit (např. co přesně je „gramáž/objem" u kusového zboží,
jaký formát čeká pole s vnitroobchodním kódem). Jde o UI text (nápověda pod polem, placeholder
nebo tooltip), ne o změnu datového modelu ani validace, ta už existuje (`product-form-
validation.ts` na webu, `ProductFormViewModel.kt` na mobilu). Rozsah: formulář založení/editace
zboží na obou klientech, případně i lokalizační soubory (`docs/lokalizace.md`), pokud nápověda
půjde přes překladové klíče.

## Kalkulačka a porovnání cen při zadání zboží (PLÁNOVÁNO)

**Zadání:** při zadávání nebo prohlížení zboží doplnit pomocné přepočty, aby šlo cenu z regálu
hned posoudit, ne až zpětně v grafu:

- balení víc kusů za jednu cenu (např. 6 limonád za 89,90) → dopočítat cenu za kus,
- cena za nestandardní gramáž (např. 125 g za 45,-) → dopočítat cenu za kg,
- porovnání dvou balení stejného druhu zboží s různou gramáží (0,5 kg za 300,- vs. 250 g za
  180,-) → která varianta je ve skutečnosti levnější,
- ikona „porovnat" — zapamatovat si prohlížené zboží a porovnat ho s příště naskenovaným.

Cena za jednotku hmotnosti/objemu se dnes už počítá jako `GENERATED ALWAYS` sloupec nad
`net_content_base` (`docs/datovy-model.md`, „`core.price_observation` — jádro celé aplikace"),
takže přepočet na kg/l při zadání jedné položky je hlavně o tom, zobrazit existující hodnotu
živě ve formuláři, ne o nové datové struktuře. Přepočet na **kus** je jiná jednotka než gramáž/
objem — na rozdíl od dřívějšího stavu už je `pieces_in_pack` v modelu (`Product.piecesInPack`,
`docs/stav-implementace.md`), otevřená otázka je jen, jestli se z něj má počítat jednotková
cena za kus (analogicky ke `GENERATED` sloupci výš), nebo je to čistě klientský přepočet.
Porovnání dvou zboží
(existující vs. právě skenované) může jít čistě přes existující data (`agg.price_current` pro
obě položky) bez nové perzistence — „zapamatované" zboží pro porovnání stačí držet v paměti
klienta, dokud se appka nezavře.

## Drobné zbytky z kontroly lokalizace data a čísel (ROZHODNOUT + PLÁNOVÁNO)

Při opravě lokalizace kalendáře a posunu dne (2026-08) vyšly najevo dvě menší nesrovnalosti,
které nesouvisely s opravovaným problémem a nebyly opraveny — zapsáno sem, ať nezapadnou.

**Čas dne se nikde nezobrazuje ani nezadává.** `core.price_observation.observed_at` je
`TIMESTAMPTZ` (celý okamžik, ne jen den), ale žádný klient čas dne neukazuje (web
`FormatService.date()` používá jen `dateStyle`, nikdy `timeStyle`; mobilní `formatShortDate`
podobně jen `FormatStyle.MEDIUM` pro datum) ani nezadává (web `nz-date-picker` bez
`nzShowTime`, mobilní `DatePickerDialog`, ne `DateTimePickerDialog`). Zápis ceny tak vždy nese
buď přesné „teď" (mikrosekundová přesnost), nebo poledne vybraného dne (`toObservedAtIso`
na webu i na mobilu) — nikdy čas, který si uživatel sám zvolil. Otevřená otázka: stálo by za to
umožnit zadat i čas (typicky nepodstatné pro cenu v regálu), nebo je „jen den" záměr, který
patří zdokumentovat jako vědomé rozhodnutí, ne mezeru.

**Příklad ceny v nápovědě je natvrdo v CZK.** `frontend/src/app/features/product-form/
product-form.ts` (`codeHintExample()`, `format.money(45, 'CZK')`) a mobilní
`ui/product/ProductFormScreen.kt` (`rememberMoneyFormatter("CZK").format(45)`) ukazují ukázkovou
cenu vždy v korunách bez ohledu na zvolenou zemi/zobrazovací měnu (`docs/lokalizace.md`) —
jediná drobnost, kde appka měnu nedomýšlí z kontextu jako všude jinde. Oprava je triviální
(`currencyForCountry`/`CountryService.country()` už existují a používají se vedle), jen to
nesouviselo s kalendářem/posunem dne, který se právě opravoval, proto zůstalo stranou.

## Strojový přístup k datům přes MCP server (ROZHODNOUT)

**Zadání:** vystavit veřejně čitelná data appky — ceny, katalog zboží, provozovny, vývoj ceny
v čase — jako **MCP server** (Model Context Protocol), aby se uživatel mohl zeptat svého
asistenta („kde koupím máslo nejlevněji", „zlevnilo za poslední měsíc máslo?") místo otevírání
webu. Výhradně čtení; zápis je z rozsahu vyloučený natrvalo, viz níž.

Dnes o tomhle nemluví žádný dokument ani řádek kódu — jediný výskyt MCP v repu je tranzitivní
`@modelcontextprotocol/sdk` z `@angular/cli` ve `frontend/package-lock.json` (vestavěné
`ng mcp`, nástroj pro vývoj Angularu, nic vlastního). Položka vzniká proto, aby otázka měla
odpověď zapsanou dřív, než ji někdo bude potřebovat (`docs/README.md`, „Zdroj rozhodnutí, které
v repu nejsou").

**Proč to není proti misi projektu.** Tři důvody, které z kódu nejsou vidět:

- Faktická data jsou už dnes pod **ODbL** a `docs/podminky-uziti.md` („Licence k vloženému
  obsahu") slibuje, že appka „tenhle princip dodržuje i navenek" a agregovaná data nabízí dál
  za stejných podmínek, se stejným požadavkem na uvedení zdroje. Strojový odběr je tedy naplnění
  toho slibu, ne ústupek z něj. Odpovědi MCP serveru musí nést atribuci a licenci stejně jako UI.
- Kontrakt na to už existuje. `backend/src/main/resources/graphql/schema.graphqls` má dnes
  dvanáct anonymně čitelných dotazů, které dávají jako MCP nástroj smysl skoro 1:1 —
  `searchProducts`, `searchFacets`, `productByCode`, `productLookupByCode`, `product`,
  `priceHistory`, `searchStores`, `nearbyStores`, `chains`, `categories`, `fxInfo`, `countries`.
  Je to tenká adaptérová vrstva nad hotovým API, ne nová doména.
- Licence knihoven vyhovují pravidlu „pouze svobodné licence" (`CLAUDE.md`, „Konvence") —
  oficiální MCP Java SDK i startery Spring AI jsou Apache-2.0, referenční TypeScript SDK je MIT.
  Není tu tedy riziko jako u Bucket4j nebo ML Kit.

**Čtyři překážky — a je to důvod stavu ROZHODNOUT, ne PLÁNOVÁNO:**

1. **Kolize s odstupňováním T0–T4.** `docs/reputace.md` („Odstupňování přístupu") stojí na větě
   *„anonym vidí hodnotu, ne objem"* a `PriceHistoryService` spolu s
   `config/PriceHistoryProperties.java` (`app.history.anonymous-max-days`) ji už implementují.
   MCP klient bez tokenu je z definice T0 a z definice se ptá na objem. **Otevřená otázka:**
   dostane MCP server přesně T0 rozsah jako anonymní návštěvník webu (konzistentní a
   obhajitelné — nedává nic, co by web nedal), nebo se autentizuje jménem uživatele a dědí jeho
   úroveň? Druhá varianta visí na bodu 4 níž.
2. **Podmínky užití to dnes zakazují.** `docs/podminky-uziti.md`, bod 4 zakazuje „pokoušet se
   o automatizovaný hromadný sběr dat z appky (scraping) mimo rozumnou míru". MCP server je
   přesně takový kanál, jen posvěcený. **Otevřená otázka:** bez výslovné výjimky v bodu 4 by si
   projekt protiřečil — a je to změna právního textu, tedy s datem účinnosti a novou verzí
   podmínek, ne úprava odstavce.
3. **`/graphql` nemá žádnou ochranu proti objemu.** `config/GraphQlConfig.java` registruje jen
   scalary — žádný globální rate limit, žádné omezení hloubky ani složitosti dotazu. Rate
   limitery existují pouze pro OTP (`security/OtpRateLimiter.java`), zakládání katalogu
   (`security/CatalogRateLimiter.java`) a zpětnou vazbu (`security/FeedbackRateLimiter.java`).
   **Otevřená otázka:** limit na `/graphql` je předpoklad MCP serveru, ne jeho součást — a bude
   potřeba stejně tak před veřejnou betou, nezávisle na tomhle nápadu.
4. **Neexistuje strojový přístup (M2M).** Access token má TTL 10 minut
   (`app.jwt.access-token-ttl`) a jedinou cestou k němu je OTP na e-mail
   (`controller/AuthController.java`, `POST /api/auth/otp/verify`) — žádný API klíč, žádný
   technický účet. **Otevřená otázka:** autentizovaná varianta znamená nový typ přihlašovacích
   údajů, což je samostatné rozhodnutí s vlastními důsledky pro reputaci a moderaci, ne detail
   MCP serveru.

**Co je z rozsahu vyloučené natrvalo, ne jen pro první verzi.** Zápis ceny. Reputační model
stojí na tom, že cenu vidí člověk u regálu — váhy podle přispěvatele i detekce zneužití
(`BIASED`/`IMPOSSIBLE`/`TELEPORT`/`BURST`/`CLUSTER`/`COMMERCIAL`, `docs/reputace.md`) tenhle
předpoklad používají. Agent volající `submitObservations` jde proti němu i tehdy, když je
autentizovaný. Stejně tak ven nesmí nic, co `docs/soukromi.md` drží uvnitř: `user_id` čehokoli,
kdo záznam nahlásil, `source` observace ani databázová `id` (ven jde výhradně `public_uid`).
Texty recenzí jsou T1, takže anonymní MCP server je nedostane — `ProductReviewService.reviewsFor`
to řeší už dnes (`loginRequired: true`, prázdné `items`, reálný `totalCount`).

**Vztah k `docs/ai.md`.** Ten dokument („Proč lokálně") odmítá posílat uživatelský obsah
hostovaným AI API a jmenuje přitom fotky provozoven a texty uživatelů. MCP server je opačný
směr toku: data si tahá klient, kterého si zvolil sám uživatel, a jde o veřejná ODbL data, ne
o fotky a texty. Není to tedy porušení toho rozhodnutí — ale je to dost blízko, aby to bylo
napsané výslovně, ať se obojí později nesplete.

**Kdy na to má dojít řada: ne dřív než po veřejné betě.** Nejde o pracnost, ale o data —
`docs/nasazeni.md` („Zbývá") má otevřené blokátory ještě před uzavřenou betou a
`frontend/public/robots.txt` je dnes `Disallow: /`. MCP server nad prázdnou databází aktivně
škodí: asistent odpoví „nic nevím", což je horší první dojem než žádná integrace.

**Návrh řešení, až přijde řada.** Začít **lokálním stdio MCP serverem v `tools/`** nad veřejným
GraphQL API — nulová změna backendu, žádný hosting, žádná nová auth, jde vyzkoušet proti
lokálnímu backendu a zahodit, když se neosvědčí. Teprve když se ukáže, že o to někdo stojí, a až
budou zodpovězené otázky 1–3, má smysl vzdálený endpoint přímo v backendu (starter Spring AI,
Streamable HTTP na `/mcp`, vedle dnešního `/graphql` v `frontend/Caddyfile`). Pozor na jednu
past: v produkci je introspekce GraphQL vypnutá (`application-prod.yml`), takže klient si schéma
nevytáhne za běhu a musí vycházet ze `schema.graphqls` v repu.

## Upozornění na dřív koupené zboží v mobilu (HOTOVO jinak)

Realizováno v 2026-12 jinak, než nápad počítal: místo porovnání jen v zařízení (mobil historii
skenů neukládá a web by nedostal nic) počítá server na vyžádání `myNoticeMatches` nad vlastními
cenami a účtenkami uživatele a nic neukládá — `docs/soukromi.md`, „Upozornění na vlastní zboží".
Mobil se ptá jednou denně (WorkManager) a ukáže lokální notifikaci, web odznak.

## Ruční hloubková kontrola celého katalogu (NÁPAD)

Agent spouštěný ručně na pracovní stanici provozovatele (ne na VPS): projde všechny EAN
uložené v appce a pro každý vyhledá v databázích a zdrojích o zboží (i zahraničních) informace
o kvalitě — vady, stažení z trhu, výsledky testů. Nálezy uloží **stejnou sdílenou službou**
jako denní agent (`POST /api/agent/notices/findings`, `NoticeMatchingService`), takže platí
stejná pravidla: automaticky jen úřední zdroj s EAN ověřeným proti textu zdroje, ostatní do
fronty ke schválení. Seznam EAN by agent četl přes nové čtecí API s tokenem `NOTICE_AGENT`
(katalog je veřejný, nic o uživatelích). Pozor na náklady: tisíce EAN × vyhledávání — dávky
a strop jako u prvotního načtení denního agenta.

## Veřejná nástěnka nápadů s hlasováním (NÁPAD)

Ze soukromých vláken zpětné vazby typu Nápad by správce mohl vybrané nápady přesunout na
veřejnou nástěnku, kde by ostatní hlasovali. Datový model s tím počítá (`docs/datovy-model.md`,
„Zpětná vazba" → „Výhled"): samostatná `core.idea` s textem přepsaným správcem a nullable
`source_thread_id`, hlasy v `core.idea_vote`. Soukromé vlákno se nikdy nezveřejňuje celé ani
s autorem — ven jde jen anonymizovaná kopie. **Rozhodnout:** zda hlasovat smí i nepřihlášení
(spíš ne, kvůli manipulaci), a zda autor dostane do vlákna upozornění, že jeho nápad je na
nástěnce (ano, odpovědí správce).


## Hostovaná AI, až domácí počítač nebude stačit (ROZHODNOUT)

**Zadání:** účtenky zpracovává model na domácím PC provozovatele (`docs/ai.md`, „Kde to běží").
Kdyby se appka začala používat ve velkém, nemusí to stačit. Zatím se nic nemění, tohle je
podklad pro pozdější rozhodnutí.

**Kdy to otevřít:** když budou účtenky pravidelně čekat ve frontě déle než den. Textový model
trvá ~30 s na účtenku (`docs/ai.md`), strop je tedy pod 2 900 účtenkami denně; rychlost OCR
změřená není a strop dál sníží. Dřív nejspíš začne vadit, že PC musí být zapnuté.

**Kandidát: Hetzner Inference API** (stav k 2026-12-28, před rozhodnutím ověřit znovu na
<https://www.hetzner.com/ai/inference-api/>). Placená služba od 2026-12-01, platí se jen za
spotřebu, s nastavitelným měsíčním stropem na token. Podle Hetzneru běží jen v Německu
a Finsku, obsah dotazů ani odpovědí se neukládá a netrénuje se na něm; zpracovatelská smlouva
(DPA) je ke stažení v zákaznickém účtu. Limit je 100 požadavků za minutu na model a token. Obrázky umí:

| Model | Licence | Vstup / výstup za 1M tokenů bez DPH | Pozor na |
|---|---|---|---|
| GLM 5.3 Flash | MIT | 0,10 / 0,40 € | uvažování nejde vypnout a účtuje se jako výstup |
| Qwen4 35B | Apache-2.0 | 0,055 / 0,33 € | občas vloží cizí (i čínské) slovo, přiznává to i Hetzner |

**Cena, hrubý odhad:** při 15 tis. tokenů vstupu a 4 tis. výstupu na účtenku asi 2–3 €
za 1 000 účtenek. Počty tokenů nejsou změřené. Vlastní GPU server (GEX44, ~232 €/měs. bez
IPv4, cena jen z výsledků vyhledávání) by se vyplatil až kolem 75–110 tisíc účtenek měsíčně.

**Co by přechod obnášel:**

1. **Nový souhlas.** Uživatel dnes souhlasí se zpracováním na počítači provozovatele. Předem
   změnit zásady, zvednout `app.receipt.consent-version` a účtenky se starším souhlasem dál
   zpracovávat doma (`docs/soukromi.md`, „Účtenky"). Platí i pro pouhé názvy řádků, i ty jsou
   data uživatelů. Upravit i `docs/ai.md`, „Proč lokálně", který hostované API pro obsah
   uživatelů odmítá.
2. **Změřit kvalitu, nepředpokládat ji.** Větší obecný model nemusí číst účtenky lépe než
   specializovaný `glm-ocr`, který Hetzner nenabízí. Porovnat regresní sadou
   (`tools/uctenky/regrese.py --ocr`), nejdřív jen na vlastních účtenkách provozovatele.
3. **Úprava workeru.** OCR je za rozhraním `Extractor`, ale `ai_pretty.py` a `ai_classify.py`
   volají přímo API Ollamy. Pravidla „strukturu netahá model" a „AI nikdy nerozhoduje" platí dál.

**Doporučené pořadí:** nejdřív jen textová část (čitelné názvy a kategorie): je to nejpomalejší
změřený krok a fotky účtenek zůstanou doma. OCR až potom, pokud nebude stačit ani to.

**Jde vyzkoušet i dřív:** agenti upozornění a letáků už hostovaný model používají a pracují jen
s veřejnými daty, takže na nich jde Hetzner porovnat s DeepSeekem bez změny souhlasu.

**Rozhodnout:** zda slib „zpracuje to provozovatel na svém počítači" opustit, nebo raději
přijmout delší frontu.
