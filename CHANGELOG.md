# Změny

Verze jsou společné pro server, web i mobil — postup vydání viz [`docs/vydani.md`](docs/vydani.md).
Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/), text je česky (konvence
repa, viz `CLAUDE.md`). Soubor je zdroj pravdy — `VERSION` a generované seznamy změn na webu
i v mobilu vznikají z něj přes `tools/version/sync.mjs`, needituj je ručně. **Každá položka musí
být na jednom řádku** — parser víceřádkové položky neumí, dlouhý řádek je tu žádoucí kompromis
za jednoduchost skriptu.

## [0.15.13] – 2027-01-02

### Přidáno
- Elektronickou účtenku z Rohlíku jde načíst z PDF; soubor přečte přímo prohlížeč a na server odejdou jen vybrané položky, bez jména, adresy a čísla dokladu (web, server)

### Změněno
- Zboží, které už jednou někdo na účtence z daného obchodu spároval, se ukáže rovnou pod svým názvem z katalogu a rozpoznávání mu název znovu nevymýšlí (server, rozpoznávání účtenek, web, mobil)

### Opraveno
- Účtenky z českého Kauflandu: prodejna a datum nákupu se rozpoznají, hlavička se neukazuje jako zboží a vážené zboží má cenu za kilogram místo zaplacené částky (rozpoznávání účtenek)
- Když se na účtence nepřečte celková částka, nevezme se místo ní částka z platebního terminálu a údaje o platbě kartou se neodešlou na server (rozpoznávání účtenek)
- Součet vytištěný bez diakritiky („Soucet s DPH/VAT") a daňový rozpis pod ním se neukazují jako zboží, stejně tak poznámka „Naše cena" na účtenkách COOP (rozpoznávání účtenek)

## [0.15.12] – 2026-12-28

### Přidáno
- Německé účtenky se čtou podle vlastních pravidel, stejně se zkusí i rakouské (rozpoznávání účtenek)

### Opraveno
- Když se na účtence nenajde celková částka, údaje z platby kartou se neposílají na server jako řádky účtenky (rozpoznávání účtenek)
- Opakované rozpoznání účtenky, jejíž fotka už je smazaná, zachová zemi, měnu a jazyk z prvního čtení (server, rozpoznávání účtenek)
- Německé zálohy na lahve se nezveřejňují jako zboží (server)
- Rakouská adresa se čtyřmístným PSČ se z účtenky správně rozdělí na ulici, PSČ a město (server, web, mobil)
- Názvy z účtenky se čistí v jejím jazyce: slovenská účtenka dostane slovenskou diakritiku, německá německou, ne českou (rozpoznávání účtenek)
- Zboží založené ze zahraniční účtenky má název uložený v jazyce země obchodu, ne v jazyce aplikace (server)

## [0.15.11] – 2026-12-28

### Přidáno
- Mapu při výběru místa obchodu jde zvětšit přes celou obrazovku; místo se do formuláře přenese až potvrzením (web, mobil)
- V Nastavení jde zapnout automatické otevírání mapy, když se při zakládání obchodu dohledá jeho poloha; výchozí je vypnuto (web, mobil)
- Polohu obchodu jde zadat vložením souřadnic nebo odkazu z openstreetmap.org (web, mobil)

### Změněno
- Mapa ve formuláři obchodu se sama neotevře ani u nalezené adresy a obchodu z nabídky OpenStreetMap, stejně jako na webu (mobil)

### Opraveno
- Když OpenStreetMap dům z adresy nezná, mapa se otevře aspoň na správné obci, ne na středu Česka (server, web, mobil)
- Označení místa na mapě u nenalezené adresy už nepřepíše adresu z účtenky nejbližším známým domem (web, mobil)
- Adresa bez uvedené země se nedohledá v jiném státě, kterému neodpovídá PSČ (server)
- Oprava adresy vrátí i zemi převzatou z původně nalezeného místa (web, mobil)

## [0.15.10] – 2026-12-28

### Změněno
- Stránku akčního letáku, kterou automat jednou přečetl, už znovu nečte: po chybě se dočtou jen chybějící stránky a stejný leták vystavený jako nový soubor využije dřívější přečtení (server, agent letáků)

### Opraveno
- Leták, jehož rozpoznaný výsledek server odmítne, se už nezkouší pořád dokola; nové čtení spustí moderátor přes „Rozpoznat znovu“ (server, agent letáků)

## [0.15.9] – 2026-12-28

### Změněno
- Nový obchod z účtenky má souřadnice dohledané z adresy rovnou po otevření formuláře, bez kliknutí na „Najít souřadnice“; mapa se otevře až na kliknutí (web)

### Opraveno
- Adresa slovenského obchodu se dohledá i u účtenky, ze které se nepoznal stát, a formulář podle ní nastaví zemi (server, web, mobil)
- Adresa se slovem „ulica“ nebo „ul.“ se v OpenStreetMap dohledá (server)
- Nedostupná služba OpenStreetMap se při hledání souřadnic nehlásí jako nenalezená adresa (server, web, mobil)

## [0.15.8] – 2026-12-27

### Opraveno
- Mapa ve formuláři obchodu i v detailu obchodu se zase zobrazí a jde v ní kliknutím nebo přetažením značky vybrat přesné místo (web)
- Když se mapu nepodaří stáhnout, třeba bez signálu, tlačítko „Zobrazit mapu“ nezůstane viset v načítání a jde to zkusit znovu (web)

## [0.15.7] – 2026-12-27

### Opraveno
- Účtenka z Billy nese adresu prodejny, ne sídla firmy, takže se nenabídne Billa potvrzená u jiné účtenky (worker)
- Nový obchod z účtenky bez PSČ má předvyplněné i město včetně městské části, ne jen ulici (web, mobil)
- Účtenka bez PSČ nenabídne pobočku ve stejné ulici a se stejným číslem v jiném městě (server)
- Nové rozpoznání účtenky z Billy zahodí dřív uloženou adresu sídla firmy (server, worker)

## [0.15.6] – 2026-12-26

### Opraveno
- Účtenka nenabídne jinou pobočku řetězce, než jaká je na ní vytištěná, ani když je v katalogu jediná (server)

## [0.15.5] – 2026-12-26

### Opraveno
- Česká účtenka s vytištěným kurzem eura se už nevydává za slovenskou (worker)
- Stát se pozná i z českého a irského DIČ bez popisku; měna a čas nákupu sedí u všech států EU (worker)
- Přepočet účtenky bere kurz ke dni nákupu v místě obchodu a nové rozpoznání nepřepíše eura na koruny (server)
- Návrh obchodu u účtenky nepřehlédne správnou pobočku, když má řetězec hodně poboček v jiné zemi (server)
- Zemi podle mobilní sítě formulář nového obchodu jen nabídne; na server se dostane až po potvrzení (mobil)
- Appka nespadne na tabletu bez mobilního připojení (mobil)
- Nové rozpoznání více než pěti účtenek najednou zpracuje všechny, ne jen prvních pět (worker)

## [0.15.4] – 2026-12-26

### Přidáno
- Slovenské účtenky: appka pozná eura, celkovou částku, adresu prodejny i množství a ceny položek (worker, server)
- Stát účtenky se pozná z DIČ kterékoli země EU, i když je popisek v jiném jazyce nebo chybí (worker)
- Slovensko se pozná z IČ DPH i se špatně přečteným popiskem, a když na účtence chybí, podle IČO s PSČ, eur nebo slovenských slov (worker)
- Datum a čas nákupu se čtou v časovém pásmu státu z účtenky, včetně maďarského zápisu data (worker)
- Částky na účtence jsou v její měně a v závorce přepočtené do měny zvolené země kurzem ČNB ke dni nákupu (web, mobil, server)
- Formulář nového obchodu předvyplní zemi podle účtenky (web, mobil) nebo podle mobilní sítě (mobil)
- V zahraničí mobil nabídne přepnutí země a u nového zboží jazyk místního názvu; pozná to podle mobilní sítě, bez polohy a bez dalšího oprávnění (mobil)
- U údajů obchodu přečtených z účtenky je tlačítko „Potvrdit obchod“, které ho založí a rovnou k účtence uloží (web, mobil)

### Opraveno
- Účtenku v eurech nejde omylem zveřejnit v obchodě s korunami a takový obchod se u ní ani nenavrhne (web, mobil, server)
- Další účtenka ze stejného obchodu dostane jeho návrh, i když se adresa nebo IČO přečetly trochu jinak (server)
- Řádky s koncem čísla platební karty se z účtenky neodešlou, ani když se na ní nenajde celková částka (worker)
- Datum kurzu u přepočtu z koruny nebo na korunu je den kurzovního lístku, ne den ceny (server)

## [0.15.3] – 2026-12-22

### Opraveno
- Čtení akčního letáku už nemá končit chybou „odpověď uťatá na max_tokens“ u stránek s více nabídkami (agent letáků)

## [0.15.2] – 2026-12-22

### Přidáno
- Obchodní řetězce pro Česko, Slovensko, Polsko, Maďarsko, Rumunsko, Rakousko a Německo; hledají se i podle dalších názvů (server, web, mobil)
- Správa řetězců pro správce: přidání, úprava a skrytí řetězce; ruční změny další import nepřepíše (web, server)

### Změněno
- Položka „Účet“ v menu rozbalí nabídku (profil, příspěvky, účtenky, administrace podle role, odhlášení) místo samostatné stránky s tlačítky; po přihlášení i odhlášení appka přejde na úvodní stránku (web)

### Opraveno
- Země v Nastavení je jedna pro celý účet: změna v mobilu se projeví na webu a naopak, změna jazyka ji už nepřepíše (web, mobil, server)
- Po změně země se hledání a přehled upozornění načtou znovu, výsledky dvou zemí se už nesmíchají (web, mobil)
- Akce z letáku i upozornění u zahraničního řetězce ukazují kód země (web, mobil)
- Změna země ve formuláři obchodu zruší řetězec z původní země, obchod se tak nepřiřadí k cizímu řetězci (web, mobil, server)
- U zdrojů letáků a nahrání letáku jde vybrat země řetězce a appka řekne, když se řetězec nenašel nebo se seznam nepodařilo načíst (web)
- Když se v jiné záložce přihlásí jiný účet, otevřený formulář profilu se načte znovu a údaje původního účtu se do nového neuloží (web)
- Odhlášení platí, i když zrovna probíhá obnova přihlášení, a z hledání po něm zmizí výsledky s vlastním nepotvrzeným zbožím (web)

## [0.15.1] – 2026-12-21

### Změněno
- Appka starší než 0.15.0 se už k serveru nepřipojí a vyzve k aktualizaci, protože by v ní nefungovala zpětná vazba (server, mobil)

## [0.15.0] – 2026-12-21

### Přidáno
- Zpětná vazba jako soukromá konverzace se správcem: založíš vlákno (chyba, nápad, dotaz, pochvala), správce ti v appce odpoví a nepřečtenou odpověď uvidíš na odznaku; vlákno můžeš kdykoli smazat (web, mobil, server)
- Občasná nenápadná výzva ke zpětné vazbě s 👍/👎 — jde odložit a po druhém odmítnutí se už neukáže (web, mobil)
- Administrace zpětné vazby pro správce: odpovědi, interní poznámky, stavy, skrytí zprávy a blokace jen zpětné vazby; autor je vidět jen pod pseudonymem (web, server)
- Akce z letáků obchodů u zboží: cena, platnost od–do a přeškrtnutá běžná cena, i u akcí, které teprve začnou; jsou to oznámení obchodu, do cen z regálu ani grafu se nemíchají (server, web, mobil)
- Akční letáky čte automat a zveřejňuje moderátor: leták stažený ze zdroje nastaveného správcem nebo nahraný ručně se rozpozná po stránkách, moderátor položky porovná s obrázkem letáku, opraví a schválí; neznámé zboží se založí (server, web)

### Změněno
- Zpětnou vazbu posílá jen přihlášený uživatel a ukládá se méně údajů: bez IP adresy, bez kontaktního e-mailu, technické údaje jen se souhlasem; uzavřená vlákna se po roce smažou (server)
- Název zboží ve tvém jazyce je nepovinný, když zboží už má název v jiném jazyce (třeba slovenský z Open Food Facts nebo vyplněný v sekci jiných jazyků); tlačítko „Převzít název“ zkopíruje cizí název do pole, kde ho stačí upravit (web, mobil)

## [0.14.1] – 2026-12-17

### Změněno
- Automat, který denně sbírá upozornění ke zboží z veřejných zdrojů, se spouští jen v hodinách, kdy je strojové zpracování levnější; časy jdou změnit v nastavení serveru bez úpravy kódu (server)

## [0.14.0] – 2026-12-17

### Přidáno
- Upozornění ke zboží: stažení z prodeje, nálezy úřadů, výsledky testů a ocenění se ukazují přímo u zboží — výrazná karta na detailu, ikonka u miniatury v hledání, upozornění hned po naskenování kódu nebo vyhledání EANu, souhrn i upozornění u řádků účtenky a nová stránka se seznamem všech upozornění s filtrem druhu, zemí a kategorií (server, web, mobil)
- Přehled „Týká se tvého zboží“ ukáže přihlášenému upozornění ke zboží, které sám zapsal; appka to jednou denně zkontroluje a dá vědět oznámením v telefonu — bez názvu zboží na zamčené obrazovce a bez notifikací přes Google (server, web, mobil)
- Upozornění sbírá denně automat z veřejných zdrojů (Potraviny na pranýři, SZPI, hygiena, SVS, evropský Safety Gate a RASFF a úřady okolních zemí); zveřejňuje je moderátor, sám se zveřejní jen nález úřadu s ověřeným čárovým kódem (server, web)
- Ve vyhledávání zboží i u řádku účtenky jde čárový kód naskenovat fotoaparátem nebo napsat; neznámý kód nabídne „Přidat zboží s tímto kódem“ s předvyplněným formulářem (web, mobil)
- Zboží, které nezná Open Food Facts, se dohledá i v Open Beauty Facts, Open Pet Food Facts a Open Products Facts — drogerie, krmivo i další nepotravinové zboží (server, web, mobil)

### Opraveno
- Sken kódu ve formuláři nového zboží teď hledá v katalogu i v Open Food Facts a nabídne existující zboží, dřív kód jen opsal do pole; ručně vyplněnou značku ani názvy nepřepíše (mobil)
- Účtenky z nakloněné nebo zvlněné fotky, kde se ceny odtrhly od názvů nebo se součet „Celkem“ zalomil na dva řádky, se přečtou správně (server)
- Vážené zboží na účtenkách Albert a Penny (značka zalomená na vlastní řádek, tára, dvojí značka) se zapíše jako cena za kg, ne jako balení; najde se i datum s časem na jednom řádku (server)

## [0.13.7] – 2026-11-17

### Přidáno
- Cenu jde zapsat i v obchodě bez signálu: stačí naskenovat kód, vybrat obchod z těch, které telefon už zná, a cena se uloží v telefonu a odešle sama po připojení; co čeká a co potřebuje doplnit, ukazuje nová obrazovka Čekající ceny (mobil)
- Seznam účtenek jde filtrovat podle stavu (K vyřízení, Zpracovává se, Hotové, Nezpracováno) s počtem u každé volby; když některá účtenka čeká na spárování, seznam se otevře rovnou na „K vyřízení“, takže se rozpracovaná účtenka neztratí na další stránce (server, web, mobil)

### Změněno
- Appka i web oslovují všude stejně, tykáním — v mobilu dřív účtenky a několik dalších obrazovek vykaly (německy „Sie“), stejně jako pár chybových hlášek serveru (web, mobil, server)

### Opraveno
- Text plných tlačítek (např. „Naskenovat účtenku“) je v tmavém režimu bílý a dobře čitelný — dřív byl tmavě fialový na modré (mobil)
- Účtenky z pokladen, které tisknou ceny bez haléřů (např. farmářské prodejny se sloupci „Polozka DPH Pocet Cena/ks Celkem“), se přečtou správně — vážené maso jako cena za kg, se zaokrouhlením pod částkou Celkem a datem, kde čas stojí před datem (server)
- Aktuální cena v obchodě se po zdražení nebo zlevnění přizpůsobí hned — starší zápisy v ní váží méně (poločas 14 dní), dřív rozhodovala celá historie (server)
- Chyba při přepočtu ceny jednoho zboží už nezastaví přepočet cen ostatním a fronta přepočtu se průběžně uklízí (server)
- Když je na účtence Tesco stejné zboží na více řádcích, slevy Clubcard se rozdělí mezi ně — dřív dostal celou slevu první řádek a ostatní žádnou (server)

## [0.13.6] – 2026-11-08

### Přidáno
- V detailu účtenky se slevou jde zvolit, jestli se nakupovalo s věrnostní kartou obchodu — s kartou se slevy zapíšou jako klubové ceny, bez karty jako akční, a u řádku je vidět, jaká cena vznikne; volba se pamatuje jen v zařízení pro další účtenky ze stejného řetězce (server, web, mobil)

### Změněno
- Navržené zakrytí účtenky je průsvitné šrafované, ne černé, takže je vidět, co zakrývá; jde ho přepínačem „Zakrýt“ vypnout a na mobilu prstem posunout a zvětšit nebo zmenšit, černě se vypálí až při odeslání (web, mobil)
- Návrh kategorie u zboží z účtenky se řídí slovníkem názvů, takže tvarohové dezerty, nanuky, uzeniny, sýry nebo sirupy už nekončí v nesouvisející kategorii (server)

### Opraveno
- Formulář nového zboží z účtenky předvyplní gramáž i u násobného balení — u „8X50ML" celkových 400 ml (server)
- Cena za kus se z účtenky neztratí, když se desetinná tečka v ceně přečte jako dvojtečka (server)
- Název obchodu z účtenky už není IČO, zápis z obchodního rejstříku ani kontakt, i když je horní okraj účtenky useknutý (server)

## [0.13.5] – 2026-11-08

### Přidáno
- U účtenky appka nabídne obchody z OpenStreetMap podle adresy vytištěné na účtence, ne podle místa, kde zrovna jste; vybraný obchod předvyplní formulář nového obchodu (server, web, mobil)

### Opraveno
- Účtenka dostane návrh obchodu, i když jste ho mezitím založili u jiné účtenky; návrh se řídí obchodem, který jste naposledy potvrdili u účtenky se stejnou hlavičkou (server)
- Návrh zboží na účtence už nenabízí zboží ani kód, který jste u řádku dřív odmítli (server)
- Potvrzení obchodu u účtenky už nevyprší kvůli dlouhému přepočtu ostatních účtenek, ten běží na pozadí (server)

## [0.13.4] – 2026-11-06

### Změněno
- Databáze serveru je pro správu dostupná přes zabezpečené SSH spojení, zvenku zůstává uzavřená (server)

## [0.13.3] – 2026-11-06

### Přidáno
- Z účtenky jde zveřejnit i zboží, které se nepodařilo spárovat — uloží se s názvem, cenou, obchodem a časem nákupu jako „zboží z účtenky" a stejné zboží z dalších účtenek se k němu přiřadí samo; s čárovým kódem z účtenky ho najde i sken (server, web, mobil)
- Když součet položek nesedí s částkou na účtence, appka na to upozorní a označí řádky ke kontrole (server, web, mobil)
- Zboží z účtenky jde spárovat se skutečným zbožím; vlastní ceny se přesunou hned, ceny ostatních po potvrzení dalším člověkem (server, web, mobil)

### Opraveno
- Moje příspěvky ukazují sloučené zboží jako „Sloučeno", ne „Zveřejněno", a u zboží bez čárového kódu už neslibují, že ho ostatní najdou skenem (server, web, mobil)

## [0.13.2] – 2026-11-03

### Opraveno
- Nové přečtení účtenky doplní do formuláře nového zboží gramáž a návrh kategorie, i když se řádky účtenky nezměnily (server)
- Oprava obchodu nebo data nákupu u účtenky se neztratí, když ji zrovna ve stejnou chvíli server znovu čte (server)

## [0.13.1] – 2026-11-03

### Přidáno
- Po zlepšení rozpoznávání jde už zpracovanou účtenku přečíst znovu; potvrzené, ručně spárované i ignorované řádky zůstanou, jak byly (server)

### Opraveno
- Účtenky z prodejen COOP se čtou správně — množství patří ke správné položce a pozná se prodejna (server)
- Cena z účtenky se zapíše v měně obchodu, ne vždy v korunách (server)

## [0.13.0] – 2026-11-02

### Přidáno
- Při skenování účtenky zůstane displej rozsvícený a jde zapnout svítilna, ať na účtenku nepadá stín (mobil)
- Účtenka se najde i na světlé podložce; když ji appka přesto nevidí, poradí a nabídne snímání podle rámečku na displeji (mobil)
- Ťuknutí na řádek účtenky rovnou nabídne, co je potřeba — vybrat zboží, potvrdit návrh, nebo řádek ignorovat (web, mobil)
- Průvodce „Doplnit nerozpoznané" projde jen řádky, které appka sama nepoznala, a po každém skočí na další (web, mobil)
- Řádky účtenky jsou rozdělené na „k doplnění", „ke kontrole", „připraveno k potvrzení" a hotové (web, mobil)
- Zboží, které podle EAN z účtenky zná Open Food Facts, se navrhne samo a založí se při potvrzení účtenky (server, web, mobil)
- Formulář nového zboží z účtenky má předvyplněnou kategorii a gramáž — z účtenky, z podobného zboží v katalogu nebo jako návrh počítače ke kontrole (server, web, mobil)

### Opraveno
- Zboží s EAN z účtenky se spáruje, i když obchod účtenky ještě není potvrzený (server)
- Účtenky Penny s váženým zbožím se přečtou správně, včetně data a zaokrouhlení (server)
- Řádek s hlavičkou sloupce na účtenkách Albert se už nebere jako nerozpoznaná položka (server)
- Na malém displeji nebo s otevřenou klávesnicí jdou tlačítka v panelu řádku účtenky dosáhnout posunutím (mobil)

## [0.12.0] – 2026-11-02

### Přidáno
- Řádky účtenky se ukazují čitelně — místo „NUGETA ARASÍDOVÁ340G" třeba „Nugeta arašídová 340g"; původní tisk zůstává vidět vedle (server, web, mobil)
- Když appka podle názvu na účtence jednoznačně pozná zboží, nabídne ho jako odhad; řádek zůstane nezaškrtnutý, dokud ho uživatel nezkontroluje (server, web, mobil)
- EAN přečtený z účtenky se ukáže u řádku a předvyplní se do formuláře nového zboží (web, mobil)
- Potvrzený řádek účtenky s EAN doplní kód zboží, které ho ještě nemá — příště se takové zboží spáruje samo (server)
- Účtenky TAMDA FOODS se přečtou včetně EAN každé položky (server)
- Provozovatel může názvy, které se na účtenkách často opakují, spárovat se zbožím centrálně — appka je pak nabídne všem (server)

### Opraveno
- Fotka celé účtenky se přečte celá — dřív se text dlouhé účtenky mohl potichu useknout (server)
- Kódy s omezeným oběhem ve tvaru GTIN-14 a kupóny UPC se už neberou jako EAN zboží (server, web, mobil)

## [0.11.1] – 2026-10-26

### Přidáno
- „Obchod tu není — přidat nový" v detailu účtenky předvyplní formulář nového obchodu názvem, adresou a IČO, které appka z účtenky přečetla — není potřeba je opisovat (web, mobil)

### Opraveno
- Hledání obchodu najde i víc slov naráz v libovolném pořadí — „Lidl Brno" nebo „Vídeňská Lidl" — dřív nenašlo nic (server, web, mobil)
- Rozpracovanou účtenku nafocenou jedním účtem už po přihlášení jiného účtu v témže telefonu nikdo jiný neuvidí ani neodešle (mobil)
- Zpracování účtenky, které trvalo déle, už nemůže omylem vrátit do fronty účtenku, na které se právě pracuje znovu (server)

## [0.11.0] – 2026-10-24

### Přidáno
- Před snímáním účtenky appka ukáže čáru, ke které srovnat horní okraj, a animací naznačí posun telefonu dolů; první díl se uloží až po krátkém odpočtu v klidu, takže už nevyjde nakloněný ani s kusem stolu (mobil)
- Délku odpočtu před snímáním účtenky jde nastavit v Nastavení — 1 až 5 s, výchozí 2 s (mobil)
- Při prvním snímání účtenky se ukáže krátký návod, pak je k dispozici pod tlačítkem „Jak na to" (mobil)

### Opraveno
- Zakrytí citlivých údajů na účtence zakryje i okrajový pruh pixelů, který dřív mohl zůstat vidět (web)
- U váhového zboží z účtenky bez přečteného množství se už nezapíše zaplacená částka jako cena za kilogram (server)
- Účtenka nad 1000 Kč z pokladny, která netiskne mezeru v tisících, se přečte celá — se součtem i drahými položkami (server)
- Po smazání nafoceného dílu účtenky snímání správně ví, kolik dílů už má (mobil)

## [0.10.0] – 2026-10-21

### Přidáno
- Účtenky: celou účtenku jde nafotit (mobil) nebo nahrát (web), appka z ní přečte zboží a ceny a uživatel je jen zkontroluje a potvrdí; citlivé údaje se dají před odesláním zakrýt (server, web, mobil)
- Na detailu zboží je karta „Názvy na účtenkách" — jak se zboží jmenuje na účtenkách jednotlivých obchodů (web)
- Ve formuláři zboží na webu jde naskenovat čárový kód a název se předvyplní (web)
- Obchody v okolí appka při zápisu ceny hledá sama hned po otevření a ukáže je jako seznam se vzdáleností — tlačítko „Najít v okolí" tím zmizelo (mobil)
- Když v okolí žádný známý obchod není, appka nabídne provozovny z OpenStreetMap a vybraná z nich předvyplní celý formulář nového obchodu včetně adresy (server, mobil)
- V Nastavení jde zvolit, co znamená „v okolí" — 200 m až 5 km, výchozích 500 m; ze seznamu jde jedním klepnutím hledat i v širším okruhu (mobil)

### Změněno
- Souřadnice nového obchodu se dohledají samy z vyplněné adresy, tlačítko „Najít souřadnice" zůstalo jen jako ruční zopakování (mobil)
- „Přidat nový obchod" je vidět jako tlačítko pod seznamem, ne až jako poslední položka rozbalovací nabídky (mobil)

### Opraveno
- Výpadek služby pro dohledání adresy už nesmaže adresu vyplněnou ve formuláři obchodu po klepnutí do mapy; appka místo toho řekne, že adresu teď dohledat nejde (web, mobil)
- Při zakládání obchodu, který už v katalogu je, appka nabídne správnou pobočku, ne jinou se stejným názvem ve stejném městě (server, mobil)
- Když poloha chybí, appka řekne proč a co s tím — jinak se zachová u nepovoleného přístupu, vypnuté polohy a nezdařeného zaměření; dřív z toho byla jediná hláška bez rady (mobil)
- Obchod ve vzdálenosti kolem 200 m už z okolí nevypadne kvůli zaokrouhlení polohy, které appka posílá serveru kvůli soukromí (server, mobil)
- Appka umí požádat o přesnou polohu: s přibližnou ji systém posouval až o 1,5 km, takže obchod v okolí nenašla a souřadnice nově zakládané provozovny byly o kilometr vedle (mobil)
- Naposledy použitý obchod je předvybraný i bez signálu — appka si ho pamatuje celý, ne jen jeho id (mobil)
- Pokus o založení obchodu, který už v katalogu je, nabídne ten existující místo pouhé chybové hlášky (mobil)

## [0.9.0] – 2026-09-20

### Přidáno
- Při zakládání obchodu stačí ukázat místo na mapě a adresa se doplní sama; hledání podle adresy hledá v zemi zvolené ve formuláři a jediný nález rovnou ukáže na mapě (web, mobil)

### Změněno
- Vybraný obchod je vidět i s adresou a dlouhý název se nezkracuje; vedle něj je „Změnit obchod" a „Vymazat obchod", který zruší i zapamatovanou volbu (web, mobil)

### Opraveno
- Po opravě adresy a novém hledání se k obchodu uloží nově vybrané místo, ne souřadnice z předchozího hledání (web, mobil)
- Ručně zvolená země obchodu zůstane, i když se pak pohne značkou na mapě — a s ní i měna, ve které se k obchodu zapisují ceny (web, mobil)
- Adresa se po výběru jiného místa nemíchá s předchozí: ulice, kterou nové místo nemá, zmizí (web, mobil)
- „Použít mou polohu" nepřepíše výsledek hledání, o které si uživatel řekl později (web, mobil)
- Poslední obchod zůstane předvyplněný i po výpadku sítě a hláška o nenalezené adrese se neukáže na místě, které adresu má (web, mobil)

## [0.8.0] – 2026-09-08

### Přidáno
- Fotky zboží jdou na mobilu otevřít přes celou obrazovku a přiblížit prsty, takže je na etiketě vidět složení i drobný text (mobil)
- Gramáž a objem jsou na mobilu vidět rovnou v seznamech zboží, na detailu i mezi vlastními příspěvky, ne až ve formuláři (mobil)

## [0.7.2] – 2026-09-07

### Změněno
- Formulář zboží se neptá na základní jednotku „Kus / Hmotnost / Objem": vybírá se rovnou jednotka (g/kg/ml/l) a číslo vedle ní, prázdná jednotka znamená „cena platí za celé balení" — u rohlíku ani u lahve mléka tak není co rozhodovat (web, mobil)
- Přepínač „Prodává se na váhu" je nově vidět vždy a po zapnutí schová gramáž celou — u váhového zboží ji server stejně nepoužije a za kg, litr, nebo kus se cena označuje až při zápisu ceny (web, mobil)
- Sekce „Názvy v jiných jazycích" se už sama nerozbaluje u zboží, které Open Food Facts zná jen cizojazyčně, a po rozkliknutí nabídne nejdřív jazyk zvolené země (Země „Slovensko" → slovensky); zbylé jazyky jsou za „Další jazyky" (web, mobil)

### Opraveno
- Access token se obnovuje podle skutečné expirace, ne až po chybě: dřív appka po pár minutách nečinnosti tiše vypadala odhlášená (chybějící profil, zamlčené vlastní příspěvky), i když uživatel zůstal přihlášen (server, web, mobil)
- Uložení profilu už nesmaže dřív nastavenou přezdívku, pokud se zároveň ukládá jiná změna (web, mobil)
- Appka po startu na mobilu už chvíli neukazuje přihlašovací formulář přihlášenému uživateli (mobil)

## [0.7.1] – 2026-09-06

### Opraveno
- Změna balení na kusové zboží při úpravě položky už neuloží starou gramáž jako počet kusů (250 g → 250 ks) (server, web, mobil)

### Změněno
- Gramáž a objem se zadávají v jednotce z obalu: před číslem se vybere g/kg (u hmotnosti) nebo ml/l (u objemu), takže „60 g" jde opsat, místo aby se přepočítávalo na 0,06 kg — zvolená jednotka se pak u zboží i zobrazuje (web, mobil)

## [0.7.0] – 2026-09-05

### Přidáno
- Varianty názvů bezkódového zboží se učí z úspěšných cenových zápisů a po potvrzení dvěma různými registrovanými uživateli pomáhají s našeptáváním i překlepy (server, web, mobil)
- Moderátor může sloučit nahlášené duplicitní bezkódové produkty včetně jejich cen, recenzí, fotek a aliasů; původní odkaz se přesměruje na kanonický produkt (server, web)
- Po výběru obchodu je hned vidět, jaké bezkódové zboží už v něm máme, seřazené podle toho, jak často se v něm zapisuje cena — bez psaní (server, web, mobil)
- Moderace má záložku Duplicity s dvojicemi podezřele podobného bezkódového zboží ve stejném obchodě a kategorii, bez čekání na nahlášení (server, web)
- Moderátor může opravit název bezkódového zboží pro všechny; původní název zůstane dohledatelný jako alias (server, web)
- Tlačítko „Zapsat další zboží v tomhle obchodě" po úspěšném zápisu ceny (web)
- Zboží má název ve víc jazycích: appka ukáže název v jazyce, ve kterém běží, a když v něm název nikdo nemá, sáhne po jiném jazyce a označí jej štítkem (server, web, mobil)
- Formulář zboží upozorní, když má zboží zatím název jen cizojazyčně, a nabídne sbalenou sekci „Názvy v jiných jazycích" — pole „Název" zůstává vždy v jazyce appky (web, mobil)
- Fotky zboží se ukládají s jazykem obalu, ať se u složení nenabídne cizojazyčná etiketa (server, web, mobil)

### Změněno
- Bezkódové zboží se už nespojuje globálně jen podle volného názvu: patří konkrétnímu řetězci, nebo nezávislé provozovně, a formulář proto vybírá obchod před zbožím (server, web, mobil)
- Poslední obchod použitý pro zadání ceny se na zařízení pamatuje 30 dní, aby jej nebylo nutné vybírat při každé další položce (web, mobil)
- Našeptávání zboží najde položku i podle jednoho slova z dlouhého názvu („polévku" najde „Dršťkovou polévku s kroupami"), dřív takovou shodu délka názvu utopila (server)
- Zboží na webu našeptává průběžně při psaní, ne až po odeslání hledání (web)
- Zatím nepotvrzené zboží se v nabídce řadí až za potvrzené a je označené, ať nepotvrzený název nestojí nad zavedeným (server, web, mobil)
- Cíl sloučení duplicit vybírá moderátor z našeptávače ve stejném obchodním rozsahu místo opisování číselného ID (web)

### Zabezpečeno
- Zakládání bezkódového zboží má strop na jednu provozovnu za den a na počet nepotvrzených položek otevřených jedním účtem naráz, aby zaplevelení katalogu nešlo škálovat časem (server)

### Opraveno
- Po naskenování nebo zadání kódu se u nalezeného zboží na obrazovce zápisu ceny zobrazí obrázek zboží (web, mobil)
- Detail zboží z Open Food Facts, jehož kategorie neodpovídá našemu stromu, se otevře místo pádu (server)

## [0.6.3] – 2026-09-03

### Přidáno
- Tlačítko zpět v hlavičce mobilní appky na vnořených obrazovkách (mobil)
- Appka se před opuštěním rozepsaného formuláře nebo obrazovky zeptá, jestli zahodit neuložené změny (mobil)
- Ruční zadání kódu a baterka ve skeneru (mobil)
- Vedlejší akce detailu zboží (upravit, nahlásit) sjednoceny do jedné nabídky (web, mobil)

### Změněno
- Cena je na detailu zboží nejvýš, před grafem, kvalitou a recenzemi (web, mobil)
- Panel filtrů hledání na webu je na malých displejích sbalený za tlačítkem, výsledky se zobrazují jako karty (web)

## [0.6.2] – 2026-09-03

### Změněno
- Výsledek hledání v mobilu se zobrazuje jako karta s větší fotkou a cenou jako hlavním údajem místo řádku (mobil)
- Filtry obchodu, města, kategorie a řazení v mobilním hledání jsou sbalené za tlačítkem „Filtry a řazení“ s počtem aktivních filtrů (mobil)

## [0.6.1] – 2026-09-02

### Opraveno
- Dlouhý název obchodu už nelámal cenu do svislého sloupce jednotlivých znaků (mobil)

### Přidáno
- Moderace v záložce Ceny ukazuje u zboží čekajícího na zveřejnění počet chybějících komunitních potvrzení (web)

## [0.6.0] – 2026-09-02

### Zabezpečeno
- Formulář zpětné vazby má proof-of-work výzvu místo CAPTCHY, vrstvené limity na IP/podsíť/celkový denní počet anonymních odeslání a odkládá podezřelé zprávy do karantény místo skrytí (server, web, mobil)
- Klientská IP se čte odolně proti podvržení hlavičky `X-Forwarded-For` (server), oprava se týká i limitu na přihlašovací kódy

### Změněno
- Anonymní zápisy se do prahu potvrzení bezkódového zboží/nového obchodu už nepočítají vůbec, dřív se všechny anonymní zápisy jednoho dne počítaly jako jedno potvrzení (server)
- Poloha uživatele se před odesláním na OpenStreetMap Nominatim (reverzní geokódování) a do vyhledání obchodů v okolí zaokrouhlí na méně přesných desetinných míst, ať appka třetí straně neposílá falešně přesnou polohu (server)
- Poskytovatel mapových dlaždic je konfigurovatelný, ne natvrdo v kódu (web, mobil)

### Přidáno
- Atribuce poskytovatele mapových dlaždic přímo v mapě (dřív jen ve „O aplikaci") (mobil)
- Publikační sestavení mobilní appky teď bez podpisového klíče rovnou selže a po sestavení ověří podpis, místo aby tiše vyrobilo nepodepsaný soubor (mobil)
- Záložka „Podezřelé" v moderaci pro zprávy zpětné vazby odložené kvůli podezření na spam, s možností vrátit falešný poplach zpět do fronty (web)
- K hodnocení zboží hvězdičkami lze doplnit textovou recenzi (max 1000 znaků) — zobrazuje se pod zbožím podepsaná veřejným jménem autora, jde upravit, smazat i nahlásit (server, web, mobil)
- Výpis vlastních recenzí v „Moje příspěvky" (server, web, mobil)

## [0.5.2] – 2026-08-31

### Opraveno
- Hledání zboží a Moje příspěvky (Zboží, Ceny, Úpravy) u položek s fotkou opravdu fungují — oprava ve verzi 0.5.1 chybu ještě neodstranila (mobil)

## [0.5.1] – 2026-08-30

### Opraveno
- Hledání zboží a záložky Zboží/Ceny v Mých příspěvcích už nekončí chybou u položek s fotkou nebo obrázkem z Open Food Facts (mobil)

## [0.5.0] – 2026-08-30

### Přidáno
- Miniatura zboží (vlastní fotka, jinak Open Food Facts) ve výsledcích hledání a při zápisu ceny (server, web, mobil)
- Zpětné datum ceny („Kdy jsi cenu viděl(a)") při zápisu ceny (mobil)
- Založení zboží bez čárového kódu a rovnou zápis ceny ze záložky Hledat (mobil)

### Změněno
- Hodnocení kvality zboží je hvězdičky 1–5 (5 nejlepší) místo školní známky 1–5 (server, web, mobil)

### Opraveno
- Přihlášení přepíná na zadání kódu hned po odeslání, ne až po odpovědi serveru, a odeslání e-mailu už neblokuje request (server, web, mobil)
- Kalendář při zápisu ceny respektuje zvolený jazyk appky (dny, měsíce, první den týdne) místo pevné angličtiny (web)
- Zpětně zapsaná cena a platnost akční ceny se už neposouvají o den kvůli časovému pásmu (web)
- Datum platnosti akční ceny a relativní datum („před 3 dny") na mobilu respektují zvolený jazyk appky (mobil)

## [0.4.0] – 2026-08-29

### Přidáno
- Fotka zboží a fotka etikety rovnou při zakládání nového zboží, obě nepovinné (server, web, mobil)
- Odkazy na aditiva (E-čka) konkrétního zboží z Open Food Facts na detailu zboží (server)
- Našeptávání řetězce podle názvu při zakládání/úpravě obchodu, výběr předvyplní název obchodu (server, web, mobil)

## [0.3.0] – 2026-08-28

### Přidáno
- Předvyplnění zboží z Open Food Facts při skenu/zadání čárového kódu, který appka ještě nezná, s atribucí zdroje na detailu zboží (server, web, mobil)
- Verze appky viditelná pod titulkem na záložce Nastavení (mobil)

## [0.2.1] – 2026-08-28

## [0.2.0] – 2026-08-27

### Přidáno
- Nepovinná platnost akční ceny od–do — po vypršení zmizí z aktuálních cen, historie v grafu zůstává beze změny (server, web, mobil)
- Nepovinná URL obchodu na jeho stránku u řetězce (server, web, mobil)
- Hledání zboží podle čárového kódu, ne jen podle názvu (server, mobil)
- Verze appky viditelná v patičce webu a v „O aplikaci" v mobilu, s odkazem na seznam změn — web na `/changelog`, appka na „Novinky" (server, web, mobil)

### Změněno
- Zápis ceny je v appce schovaný za tlačítkem — appka slouží i lidem, co jen hledají ceny poblíž (mobil)
- Filtry hledání (obchod/město/řazení) přežijí přepnutí záložky (mobil)
- Zvětšená ikona v hlavičce webu, srovnaná tlačítka na stránce přihlášení pod sebe (web)

### Opraveno
- Mapa obchodu jde posunout prstem a umí vybrat obchod ze značek (mobil)
- Pád appky bez FINE oprávnění při zjišťování polohy (mobil)
- Vykreslení mapy na starém místě po skrytí/zobrazení klávesnice (mobil)

## [0.1.0] – 2026-08-24

### Přidáno
- První testovací nasazení (interní testování, ne veřejné spuštění) — hledání zboží a obchodů, zápis a přehled cen, vývoj v čase a srovnání napříč obchody, OTP přihlášení, samoobslužné smazání účtu (server, web, mobil)
