// Generováno tools/version/sync.mjs z kořenového CHANGELOG.md — needituj ručně.
// Zobrazuje features/changelog/changelog-page.ts, text je záměrně jen česky (CLAUDE.md,
// docs/lokalizace.md — legal.czechOnlyNotice vzor), UI okolo je přeložené.

export interface ChangelogItem {
  text: string;
  parts: string[];
}

export interface ChangelogSection {
  title: string;
  items: ChangelogItem[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  sections: ChangelogSection[];
}

// Nejnovější vydání první.
export const CHANGELOG: ChangelogRelease[] = [
  { version: "0.15.13", date: "2027-01-02", sections: [
      { title: "Přidáno", items: [
        { text: "Elektronickou účtenku z Rohlíku jde načíst z PDF; soubor přečte přímo prohlížeč a na server odejdou jen vybrané položky, bez jména, adresy a čísla dokladu", parts: ["web", "server"] },
      ] },
      { title: "Změněno", items: [
        { text: "Zboží, které už jednou někdo na účtence z daného obchodu spároval, se ukáže rovnou pod svým názvem z katalogu a rozpoznávání mu název znovu nevymýšlí", parts: ["server", "rozpoznávání účtenek", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Účtenky z českého Kauflandu: prodejna a datum nákupu se rozpoznají, hlavička se neukazuje jako zboží a vážené zboží má cenu za kilogram místo zaplacené částky", parts: ["rozpoznávání účtenek"] },
        { text: "Když se na účtence nepřečte celková částka, nevezme se místo ní částka z platebního terminálu a údaje o platbě kartou se neodešlou na server", parts: ["rozpoznávání účtenek"] },
        { text: "Součet vytištěný bez diakritiky („Soucet s DPH/VAT\") a daňový rozpis pod ním se neukazují jako zboží, stejně tak poznámka „Naše cena\" na účtenkách COOP", parts: ["rozpoznávání účtenek"] },
      ] },
  ] },
  { version: "0.15.12", date: "2026-12-28", sections: [
      { title: "Přidáno", items: [
        { text: "Německé účtenky se čtou podle vlastních pravidel, stejně se zkusí i rakouské", parts: ["rozpoznávání účtenek"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Když se na účtence nenajde celková částka, údaje z platby kartou se neposílají na server jako řádky účtenky", parts: ["rozpoznávání účtenek"] },
        { text: "Opakované rozpoznání účtenky, jejíž fotka už je smazaná, zachová zemi, měnu a jazyk z prvního čtení", parts: ["server", "rozpoznávání účtenek"] },
        { text: "Německé zálohy na lahve se nezveřejňují jako zboží", parts: ["server"] },
        { text: "Rakouská adresa se čtyřmístným PSČ se z účtenky správně rozdělí na ulici, PSČ a město", parts: ["server", "web", "mobil"] },
        { text: "Názvy z účtenky se čistí v jejím jazyce: slovenská účtenka dostane slovenskou diakritiku, německá německou, ne českou", parts: ["rozpoznávání účtenek"] },
        { text: "Zboží založené ze zahraniční účtenky má název uložený v jazyce země obchodu, ne v jazyce aplikace", parts: ["server"] },
      ] },
  ] },
  { version: "0.15.11", date: "2026-12-28", sections: [
      { title: "Přidáno", items: [
        { text: "Mapu při výběru místa obchodu jde zvětšit přes celou obrazovku; místo se do formuláře přenese až potvrzením", parts: ["web", "mobil"] },
        { text: "V Nastavení jde zapnout automatické otevírání mapy, když se při zakládání obchodu dohledá jeho poloha; výchozí je vypnuto", parts: ["web", "mobil"] },
        { text: "Polohu obchodu jde zadat vložením souřadnic nebo odkazu z openstreetmap.org", parts: ["web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Mapa ve formuláři obchodu se sama neotevře ani u nalezené adresy a obchodu z nabídky OpenStreetMap, stejně jako na webu", parts: ["mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Když OpenStreetMap dům z adresy nezná, mapa se otevře aspoň na správné obci, ne na středu Česka", parts: ["server", "web", "mobil"] },
        { text: "Označení místa na mapě u nenalezené adresy už nepřepíše adresu z účtenky nejbližším známým domem", parts: ["web", "mobil"] },
        { text: "Adresa bez uvedené země se nedohledá v jiném státě, kterému neodpovídá PSČ", parts: ["server"] },
        { text: "Oprava adresy vrátí i zemi převzatou z původně nalezeného místa", parts: ["web", "mobil"] },
      ] },
  ] },
  { version: "0.15.10", date: "2026-12-28", sections: [
      { title: "Změněno", items: [
        { text: "Stránku akčního letáku, kterou automat jednou přečetl, už znovu nečte: po chybě se dočtou jen chybějící stránky a stejný leták vystavený jako nový soubor využije dřívější přečtení", parts: ["server", "agent letáků"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Leták, jehož rozpoznaný výsledek server odmítne, se už nezkouší pořád dokola; nové čtení spustí moderátor přes „Rozpoznat znovu“", parts: ["server", "agent letáků"] },
      ] },
  ] },
  { version: "0.15.9", date: "2026-12-28", sections: [
      { title: "Změněno", items: [
        { text: "Nový obchod z účtenky má souřadnice dohledané z adresy rovnou po otevření formuláře, bez kliknutí na „Najít souřadnice“; mapa se otevře až na kliknutí", parts: ["web"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Adresa slovenského obchodu se dohledá i u účtenky, ze které se nepoznal stát, a formulář podle ní nastaví zemi", parts: ["server", "web", "mobil"] },
        { text: "Adresa se slovem „ulica“ nebo „ul.“ se v OpenStreetMap dohledá", parts: ["server"] },
        { text: "Nedostupná služba OpenStreetMap se při hledání souřadnic nehlásí jako nenalezená adresa", parts: ["server", "web", "mobil"] },
      ] },
  ] },
  { version: "0.15.8", date: "2026-12-27", sections: [
      { title: "Opraveno", items: [
        { text: "Mapa ve formuláři obchodu i v detailu obchodu se zase zobrazí a jde v ní kliknutím nebo přetažením značky vybrat přesné místo", parts: ["web"] },
        { text: "Když se mapu nepodaří stáhnout, třeba bez signálu, tlačítko „Zobrazit mapu“ nezůstane viset v načítání a jde to zkusit znovu", parts: ["web"] },
      ] },
  ] },
  { version: "0.15.7", date: "2026-12-27", sections: [
      { title: "Opraveno", items: [
        { text: "Účtenka z Billy nese adresu prodejny, ne sídla firmy, takže se nenabídne Billa potvrzená u jiné účtenky", parts: ["worker"] },
        { text: "Nový obchod z účtenky bez PSČ má předvyplněné i město včetně městské části, ne jen ulici", parts: ["web", "mobil"] },
        { text: "Účtenka bez PSČ nenabídne pobočku ve stejné ulici a se stejným číslem v jiném městě", parts: ["server"] },
        { text: "Nové rozpoznání účtenky z Billy zahodí dřív uloženou adresu sídla firmy", parts: ["server", "worker"] },
      ] },
  ] },
  { version: "0.15.6", date: "2026-12-26", sections: [
      { title: "Opraveno", items: [
        { text: "Účtenka nenabídne jinou pobočku řetězce, než jaká je na ní vytištěná, ani když je v katalogu jediná", parts: ["server"] },
      ] },
  ] },
  { version: "0.15.5", date: "2026-12-26", sections: [
      { title: "Opraveno", items: [
        { text: "Česká účtenka s vytištěným kurzem eura se už nevydává za slovenskou", parts: ["worker"] },
        { text: "Stát se pozná i z českého a irského DIČ bez popisku; měna a čas nákupu sedí u všech států EU", parts: ["worker"] },
        { text: "Přepočet účtenky bere kurz ke dni nákupu v místě obchodu a nové rozpoznání nepřepíše eura na koruny", parts: ["server"] },
        { text: "Návrh obchodu u účtenky nepřehlédne správnou pobočku, když má řetězec hodně poboček v jiné zemi", parts: ["server"] },
        { text: "Zemi podle mobilní sítě formulář nového obchodu jen nabídne; na server se dostane až po potvrzení", parts: ["mobil"] },
        { text: "Appka nespadne na tabletu bez mobilního připojení", parts: ["mobil"] },
        { text: "Nové rozpoznání více než pěti účtenek najednou zpracuje všechny, ne jen prvních pět", parts: ["worker"] },
      ] },
  ] },
  { version: "0.15.4", date: "2026-12-26", sections: [
      { title: "Přidáno", items: [
        { text: "Slovenské účtenky: appka pozná eura, celkovou částku, adresu prodejny i množství a ceny položek", parts: ["worker", "server"] },
        { text: "Stát účtenky se pozná z DIČ kterékoli země EU, i když je popisek v jiném jazyce nebo chybí", parts: ["worker"] },
        { text: "Slovensko se pozná z IČ DPH i se špatně přečteným popiskem, a když na účtence chybí, podle IČO s PSČ, eur nebo slovenských slov", parts: ["worker"] },
        { text: "Datum a čas nákupu se čtou v časovém pásmu státu z účtenky, včetně maďarského zápisu data", parts: ["worker"] },
        { text: "Částky na účtence jsou v její měně a v závorce přepočtené do měny zvolené země kurzem ČNB ke dni nákupu", parts: ["web", "mobil", "server"] },
        { text: "Formulář nového obchodu předvyplní zemi podle účtenky (web, mobil) nebo podle mobilní sítě", parts: ["mobil"] },
        { text: "V zahraničí mobil nabídne přepnutí země a u nového zboží jazyk místního názvu; pozná to podle mobilní sítě, bez polohy a bez dalšího oprávnění", parts: ["mobil"] },
        { text: "U údajů obchodu přečtených z účtenky je tlačítko „Potvrdit obchod“, které ho založí a rovnou k účtence uloží", parts: ["web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Účtenku v eurech nejde omylem zveřejnit v obchodě s korunami a takový obchod se u ní ani nenavrhne", parts: ["web", "mobil", "server"] },
        { text: "Další účtenka ze stejného obchodu dostane jeho návrh, i když se adresa nebo IČO přečetly trochu jinak", parts: ["server"] },
        { text: "Řádky s koncem čísla platební karty se z účtenky neodešlou, ani když se na ní nenajde celková částka", parts: ["worker"] },
        { text: "Datum kurzu u přepočtu z koruny nebo na korunu je den kurzovního lístku, ne den ceny", parts: ["server"] },
      ] },
  ] },
  { version: "0.15.3", date: "2026-12-22", sections: [
      { title: "Opraveno", items: [
        { text: "Čtení akčního letáku už nemá končit chybou „odpověď uťatá na max_tokens“ u stránek s více nabídkami", parts: ["agent letáků"] },
      ] },
  ] },
  { version: "0.15.2", date: "2026-12-22", sections: [
      { title: "Přidáno", items: [
        { text: "Obchodní řetězce pro Česko, Slovensko, Polsko, Maďarsko, Rumunsko, Rakousko a Německo; hledají se i podle dalších názvů", parts: ["server", "web", "mobil"] },
        { text: "Správa řetězců pro správce: přidání, úprava a skrytí řetězce; ruční změny další import nepřepíše", parts: ["web", "server"] },
      ] },
      { title: "Změněno", items: [
        { text: "Položka „Účet“ v menu rozbalí nabídku (profil, příspěvky, účtenky, administrace podle role, odhlášení) místo samostatné stránky s tlačítky; po přihlášení i odhlášení appka přejde na úvodní stránku", parts: ["web"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Země v Nastavení je jedna pro celý účet: změna v mobilu se projeví na webu a naopak, změna jazyka ji už nepřepíše", parts: ["web", "mobil", "server"] },
        { text: "Po změně země se hledání a přehled upozornění načtou znovu, výsledky dvou zemí se už nesmíchají", parts: ["web", "mobil"] },
        { text: "Akce z letáku i upozornění u zahraničního řetězce ukazují kód země", parts: ["web", "mobil"] },
        { text: "Změna země ve formuláři obchodu zruší řetězec z původní země, obchod se tak nepřiřadí k cizímu řetězci", parts: ["web", "mobil", "server"] },
        { text: "U zdrojů letáků a nahrání letáku jde vybrat země řetězce a appka řekne, když se řetězec nenašel nebo se seznam nepodařilo načíst", parts: ["web"] },
        { text: "Když se v jiné záložce přihlásí jiný účet, otevřený formulář profilu se načte znovu a údaje původního účtu se do nového neuloží", parts: ["web"] },
        { text: "Odhlášení platí, i když zrovna probíhá obnova přihlášení, a z hledání po něm zmizí výsledky s vlastním nepotvrzeným zbožím", parts: ["web"] },
      ] },
  ] },
  { version: "0.15.1", date: "2026-12-21", sections: [
      { title: "Změněno", items: [
        { text: "Appka starší než 0.15.0 se už k serveru nepřipojí a vyzve k aktualizaci, protože by v ní nefungovala zpětná vazba", parts: ["server", "mobil"] },
      ] },
  ] },
  { version: "0.15.0", date: "2026-12-21", sections: [
      { title: "Přidáno", items: [
        { text: "Zpětná vazba jako soukromá konverzace se správcem: založíš vlákno (chyba, nápad, dotaz, pochvala), správce ti v appce odpoví a nepřečtenou odpověď uvidíš na odznaku; vlákno můžeš kdykoli smazat", parts: ["web", "mobil", "server"] },
        { text: "Občasná nenápadná výzva ke zpětné vazbě s 👍/👎 — jde odložit a po druhém odmítnutí se už neukáže", parts: ["web", "mobil"] },
        { text: "Administrace zpětné vazby pro správce: odpovědi, interní poznámky, stavy, skrytí zprávy a blokace jen zpětné vazby; autor je vidět jen pod pseudonymem", parts: ["web", "server"] },
        { text: "Akce z letáků obchodů u zboží: cena, platnost od–do a přeškrtnutá běžná cena, i u akcí, které teprve začnou; jsou to oznámení obchodu, do cen z regálu ani grafu se nemíchají", parts: ["server", "web", "mobil"] },
        { text: "Akční letáky čte automat a zveřejňuje moderátor: leták stažený ze zdroje nastaveného správcem nebo nahraný ručně se rozpozná po stránkách, moderátor položky porovná s obrázkem letáku, opraví a schválí; neznámé zboží se založí", parts: ["server", "web"] },
      ] },
      { title: "Změněno", items: [
        { text: "Zpětnou vazbu posílá jen přihlášený uživatel a ukládá se méně údajů: bez IP adresy, bez kontaktního e-mailu, technické údaje jen se souhlasem; uzavřená vlákna se po roce smažou", parts: ["server"] },
        { text: "Název zboží ve tvém jazyce je nepovinný, když zboží už má název v jiném jazyce (třeba slovenský z Open Food Facts nebo vyplněný v sekci jiných jazyků); tlačítko „Převzít název“ zkopíruje cizí název do pole, kde ho stačí upravit", parts: ["web", "mobil"] },
      ] },
  ] },
  { version: "0.14.1", date: "2026-12-17", sections: [
      { title: "Změněno", items: [
        { text: "Automat, který denně sbírá upozornění ke zboží z veřejných zdrojů, se spouští jen v hodinách, kdy je strojové zpracování levnější; časy jdou změnit v nastavení serveru bez úpravy kódu", parts: ["server"] },
      ] },
  ] },
  { version: "0.14.0", date: "2026-12-17", sections: [
      { title: "Přidáno", items: [
        { text: "Upozornění ke zboží: stažení z prodeje, nálezy úřadů, výsledky testů a ocenění se ukazují přímo u zboží — výrazná karta na detailu, ikonka u miniatury v hledání, upozornění hned po naskenování kódu nebo vyhledání EANu, souhrn i upozornění u řádků účtenky a nová stránka se seznamem všech upozornění s filtrem druhu, zemí a kategorií", parts: ["server", "web", "mobil"] },
        { text: "Přehled „Týká se tvého zboží“ ukáže přihlášenému upozornění ke zboží, které sám zapsal; appka to jednou denně zkontroluje a dá vědět oznámením v telefonu — bez názvu zboží na zamčené obrazovce a bez notifikací přes Google", parts: ["server", "web", "mobil"] },
        { text: "Upozornění sbírá denně automat z veřejných zdrojů (Potraviny na pranýři, SZPI, hygiena, SVS, evropský Safety Gate a RASFF a úřady okolních zemí); zveřejňuje je moderátor, sám se zveřejní jen nález úřadu s ověřeným čárovým kódem", parts: ["server", "web"] },
        { text: "Ve vyhledávání zboží i u řádku účtenky jde čárový kód naskenovat fotoaparátem nebo napsat; neznámý kód nabídne „Přidat zboží s tímto kódem“ s předvyplněným formulářem", parts: ["web", "mobil"] },
        { text: "Zboží, které nezná Open Food Facts, se dohledá i v Open Beauty Facts, Open Pet Food Facts a Open Products Facts — drogerie, krmivo i další nepotravinové zboží", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Sken kódu ve formuláři nového zboží teď hledá v katalogu i v Open Food Facts a nabídne existující zboží, dřív kód jen opsal do pole; ručně vyplněnou značku ani názvy nepřepíše", parts: ["mobil"] },
        { text: "Účtenky z nakloněné nebo zvlněné fotky, kde se ceny odtrhly od názvů nebo se součet „Celkem“ zalomil na dva řádky, se přečtou správně", parts: ["server"] },
        { text: "Vážené zboží na účtenkách Albert a Penny (značka zalomená na vlastní řádek, tára, dvojí značka) se zapíše jako cena za kg, ne jako balení; najde se i datum s časem na jednom řádku", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.7", date: "2026-11-17", sections: [
      { title: "Přidáno", items: [
        { text: "Cenu jde zapsat i v obchodě bez signálu: stačí naskenovat kód, vybrat obchod z těch, které telefon už zná, a cena se uloží v telefonu a odešle sama po připojení; co čeká a co potřebuje doplnit, ukazuje nová obrazovka Čekající ceny", parts: ["mobil"] },
        { text: "Seznam účtenek jde filtrovat podle stavu (K vyřízení, Zpracovává se, Hotové, Nezpracováno) s počtem u každé volby; když některá účtenka čeká na spárování, seznam se otevře rovnou na „K vyřízení“, takže se rozpracovaná účtenka neztratí na další stránce", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Appka i web oslovují všude stejně, tykáním — v mobilu dřív účtenky a několik dalších obrazovek vykaly (německy „Sie“), stejně jako pár chybových hlášek serveru", parts: ["web", "mobil", "server"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Text plných tlačítek (např. „Naskenovat účtenku“) je v tmavém režimu bílý a dobře čitelný — dřív byl tmavě fialový na modré", parts: ["mobil"] },
        { text: "Účtenky z pokladen, které tisknou ceny bez haléřů (např. farmářské prodejny se sloupci „Polozka DPH Pocet Cena/ks Celkem“), se přečtou správně — vážené maso jako cena za kg, se zaokrouhlením pod částkou Celkem a datem, kde čas stojí před datem", parts: ["server"] },
        { text: "Aktuální cena v obchodě se po zdražení nebo zlevnění přizpůsobí hned — starší zápisy v ní váží méně (poločas 14 dní), dřív rozhodovala celá historie", parts: ["server"] },
        { text: "Chyba při přepočtu ceny jednoho zboží už nezastaví přepočet cen ostatním a fronta přepočtu se průběžně uklízí", parts: ["server"] },
        { text: "Když je na účtence Tesco stejné zboží na více řádcích, slevy Clubcard se rozdělí mezi ně — dřív dostal celou slevu první řádek a ostatní žádnou", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.6", date: "2026-11-08", sections: [
      { title: "Přidáno", items: [
        { text: "V detailu účtenky se slevou jde zvolit, jestli se nakupovalo s věrnostní kartou obchodu — s kartou se slevy zapíšou jako klubové ceny, bez karty jako akční, a u řádku je vidět, jaká cena vznikne; volba se pamatuje jen v zařízení pro další účtenky ze stejného řetězce", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Navržené zakrytí účtenky je průsvitné šrafované, ne černé, takže je vidět, co zakrývá; jde ho přepínačem „Zakrýt“ vypnout a na mobilu prstem posunout a zvětšit nebo zmenšit, černě se vypálí až při odeslání", parts: ["web", "mobil"] },
        { text: "Návrh kategorie u zboží z účtenky se řídí slovníkem názvů, takže tvarohové dezerty, nanuky, uzeniny, sýry nebo sirupy už nekončí v nesouvisející kategorii", parts: ["server"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Formulář nového zboží z účtenky předvyplní gramáž i u násobného balení — u „8X50ML\" celkových 400 ml", parts: ["server"] },
        { text: "Cena za kus se z účtenky neztratí, když se desetinná tečka v ceně přečte jako dvojtečka", parts: ["server"] },
        { text: "Název obchodu z účtenky už není IČO, zápis z obchodního rejstříku ani kontakt, i když je horní okraj účtenky useknutý", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.5", date: "2026-11-08", sections: [
      { title: "Přidáno", items: [
        { text: "U účtenky appka nabídne obchody z OpenStreetMap podle adresy vytištěné na účtence, ne podle místa, kde zrovna jste; vybraný obchod předvyplní formulář nového obchodu", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Účtenka dostane návrh obchodu, i když jste ho mezitím založili u jiné účtenky; návrh se řídí obchodem, který jste naposledy potvrdili u účtenky se stejnou hlavičkou", parts: ["server"] },
        { text: "Návrh zboží na účtence už nenabízí zboží ani kód, který jste u řádku dřív odmítli", parts: ["server"] },
        { text: "Potvrzení obchodu u účtenky už nevyprší kvůli dlouhému přepočtu ostatních účtenek, ten běží na pozadí", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.4", date: "2026-11-06", sections: [
      { title: "Změněno", items: [
        { text: "Databáze serveru je pro správu dostupná přes zabezpečené SSH spojení, zvenku zůstává uzavřená", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.3", date: "2026-11-06", sections: [
      { title: "Přidáno", items: [
        { text: "Z účtenky jde zveřejnit i zboží, které se nepodařilo spárovat — uloží se s názvem, cenou, obchodem a časem nákupu jako „zboží z účtenky\" a stejné zboží z dalších účtenek se k němu přiřadí samo; s čárovým kódem z účtenky ho najde i sken", parts: ["server", "web", "mobil"] },
        { text: "Když součet položek nesedí s částkou na účtence, appka na to upozorní a označí řádky ke kontrole", parts: ["server", "web", "mobil"] },
        { text: "Zboží z účtenky jde spárovat se skutečným zbožím; vlastní ceny se přesunou hned, ceny ostatních po potvrzení dalším člověkem", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Moje příspěvky ukazují sloučené zboží jako „Sloučeno\", ne „Zveřejněno\", a u zboží bez čárového kódu už neslibují, že ho ostatní najdou skenem", parts: ["server", "web", "mobil"] },
      ] },
  ] },
  { version: "0.13.2", date: "2026-11-03", sections: [
      { title: "Opraveno", items: [
        { text: "Nové přečtení účtenky doplní do formuláře nového zboží gramáž a návrh kategorie, i když se řádky účtenky nezměnily", parts: ["server"] },
        { text: "Oprava obchodu nebo data nákupu u účtenky se neztratí, když ji zrovna ve stejnou chvíli server znovu čte", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.1", date: "2026-11-03", sections: [
      { title: "Přidáno", items: [
        { text: "Po zlepšení rozpoznávání jde už zpracovanou účtenku přečíst znovu; potvrzené, ručně spárované i ignorované řádky zůstanou, jak byly", parts: ["server"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Účtenky z prodejen COOP se čtou správně — množství patří ke správné položce a pozná se prodejna", parts: ["server"] },
        { text: "Cena z účtenky se zapíše v měně obchodu, ne vždy v korunách", parts: ["server"] },
      ] },
  ] },
  { version: "0.13.0", date: "2026-11-02", sections: [
      { title: "Přidáno", items: [
        { text: "Při skenování účtenky zůstane displej rozsvícený a jde zapnout svítilna, ať na účtenku nepadá stín", parts: ["mobil"] },
        { text: "Účtenka se najde i na světlé podložce; když ji appka přesto nevidí, poradí a nabídne snímání podle rámečku na displeji", parts: ["mobil"] },
        { text: "Ťuknutí na řádek účtenky rovnou nabídne, co je potřeba — vybrat zboží, potvrdit návrh, nebo řádek ignorovat", parts: ["web", "mobil"] },
        { text: "Průvodce „Doplnit nerozpoznané\" projde jen řádky, které appka sama nepoznala, a po každém skočí na další", parts: ["web", "mobil"] },
        { text: "Řádky účtenky jsou rozdělené na „k doplnění\", „ke kontrole\", „připraveno k potvrzení\" a hotové", parts: ["web", "mobil"] },
        { text: "Zboží, které podle EAN z účtenky zná Open Food Facts, se navrhne samo a založí se při potvrzení účtenky", parts: ["server", "web", "mobil"] },
        { text: "Formulář nového zboží z účtenky má předvyplněnou kategorii a gramáž — z účtenky, z podobného zboží v katalogu nebo jako návrh počítače ke kontrole", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Zboží s EAN z účtenky se spáruje, i když obchod účtenky ještě není potvrzený", parts: ["server"] },
        { text: "Účtenky Penny s váženým zbožím se přečtou správně, včetně data a zaokrouhlení", parts: ["server"] },
        { text: "Řádek s hlavičkou sloupce na účtenkách Albert se už nebere jako nerozpoznaná položka", parts: ["server"] },
        { text: "Na malém displeji nebo s otevřenou klávesnicí jdou tlačítka v panelu řádku účtenky dosáhnout posunutím", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.12.0", date: "2026-11-02", sections: [
      { title: "Přidáno", items: [
        { text: "Řádky účtenky se ukazují čitelně — místo „NUGETA ARASÍDOVÁ340G\" třeba „Nugeta arašídová 340g\"; původní tisk zůstává vidět vedle", parts: ["server", "web", "mobil"] },
        { text: "Když appka podle názvu na účtence jednoznačně pozná zboží, nabídne ho jako odhad; řádek zůstane nezaškrtnutý, dokud ho uživatel nezkontroluje", parts: ["server", "web", "mobil"] },
        { text: "EAN přečtený z účtenky se ukáže u řádku a předvyplní se do formuláře nového zboží", parts: ["web", "mobil"] },
        { text: "Potvrzený řádek účtenky s EAN doplní kód zboží, které ho ještě nemá — příště se takové zboží spáruje samo", parts: ["server"] },
        { text: "Účtenky TAMDA FOODS se přečtou včetně EAN každé položky", parts: ["server"] },
        { text: "Provozovatel může názvy, které se na účtenkách často opakují, spárovat se zbožím centrálně — appka je pak nabídne všem", parts: ["server"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Fotka celé účtenky se přečte celá — dřív se text dlouhé účtenky mohl potichu useknout", parts: ["server"] },
        { text: "Kódy s omezeným oběhem ve tvaru GTIN-14 a kupóny UPC se už neberou jako EAN zboží", parts: ["server", "web", "mobil"] },
      ] },
  ] },
  { version: "0.11.1", date: "2026-10-26", sections: [
      { title: "Přidáno", items: [
        { text: "„Obchod tu není — přidat nový\" v detailu účtenky předvyplní formulář nového obchodu názvem, adresou a IČO, které appka z účtenky přečetla — není potřeba je opisovat", parts: ["web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Hledání obchodu najde i víc slov naráz v libovolném pořadí — „Lidl Brno\" nebo „Vídeňská Lidl\" — dřív nenašlo nic", parts: ["server", "web", "mobil"] },
        { text: "Rozpracovanou účtenku nafocenou jedním účtem už po přihlášení jiného účtu v témže telefonu nikdo jiný neuvidí ani neodešle", parts: ["mobil"] },
        { text: "Zpracování účtenky, které trvalo déle, už nemůže omylem vrátit do fronty účtenku, na které se právě pracuje znovu", parts: ["server"] },
      ] },
  ] },
  { version: "0.11.0", date: "2026-10-24", sections: [
      { title: "Přidáno", items: [
        { text: "Před snímáním účtenky appka ukáže čáru, ke které srovnat horní okraj, a animací naznačí posun telefonu dolů; první díl se uloží až po krátkém odpočtu v klidu, takže už nevyjde nakloněný ani s kusem stolu", parts: ["mobil"] },
        { text: "Délku odpočtu před snímáním účtenky jde nastavit v Nastavení — 1 až 5 s, výchozí 2 s", parts: ["mobil"] },
        { text: "Při prvním snímání účtenky se ukáže krátký návod, pak je k dispozici pod tlačítkem „Jak na to\"", parts: ["mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Zakrytí citlivých údajů na účtence zakryje i okrajový pruh pixelů, který dřív mohl zůstat vidět", parts: ["web"] },
        { text: "U váhového zboží z účtenky bez přečteného množství se už nezapíše zaplacená částka jako cena za kilogram", parts: ["server"] },
        { text: "Účtenka nad 1000 Kč z pokladny, která netiskne mezeru v tisících, se přečte celá — se součtem i drahými položkami", parts: ["server"] },
        { text: "Po smazání nafoceného dílu účtenky snímání správně ví, kolik dílů už má", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.10.0", date: "2026-10-21", sections: [
      { title: "Přidáno", items: [
        { text: "Účtenky: celou účtenku jde nafotit (mobil) nebo nahrát (web), appka z ní přečte zboží a ceny a uživatel je jen zkontroluje a potvrdí; citlivé údaje se dají před odesláním zakrýt", parts: ["server", "web", "mobil"] },
        { text: "Na detailu zboží je karta „Názvy na účtenkách\" — jak se zboží jmenuje na účtenkách jednotlivých obchodů", parts: ["web"] },
        { text: "Ve formuláři zboží na webu jde naskenovat čárový kód a název se předvyplní", parts: ["web"] },
        { text: "Obchody v okolí appka při zápisu ceny hledá sama hned po otevření a ukáže je jako seznam se vzdáleností — tlačítko „Najít v okolí\" tím zmizelo", parts: ["mobil"] },
        { text: "Když v okolí žádný známý obchod není, appka nabídne provozovny z OpenStreetMap a vybraná z nich předvyplní celý formulář nového obchodu včetně adresy", parts: ["server", "mobil"] },
        { text: "V Nastavení jde zvolit, co znamená „v okolí\" — 200 m až 5 km, výchozích 500 m; ze seznamu jde jedním klepnutím hledat i v širším okruhu", parts: ["mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Souřadnice nového obchodu se dohledají samy z vyplněné adresy, tlačítko „Najít souřadnice\" zůstalo jen jako ruční zopakování", parts: ["mobil"] },
        { text: "„Přidat nový obchod\" je vidět jako tlačítko pod seznamem, ne až jako poslední položka rozbalovací nabídky", parts: ["mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Výpadek služby pro dohledání adresy už nesmaže adresu vyplněnou ve formuláři obchodu po klepnutí do mapy; appka místo toho řekne, že adresu teď dohledat nejde", parts: ["web", "mobil"] },
        { text: "Při zakládání obchodu, který už v katalogu je, appka nabídne správnou pobočku, ne jinou se stejným názvem ve stejném městě", parts: ["server", "mobil"] },
        { text: "Když poloha chybí, appka řekne proč a co s tím — jinak se zachová u nepovoleného přístupu, vypnuté polohy a nezdařeného zaměření; dřív z toho byla jediná hláška bez rady", parts: ["mobil"] },
        { text: "Obchod ve vzdálenosti kolem 200 m už z okolí nevypadne kvůli zaokrouhlení polohy, které appka posílá serveru kvůli soukromí", parts: ["server", "mobil"] },
        { text: "Appka umí požádat o přesnou polohu: s přibližnou ji systém posouval až o 1,5 km, takže obchod v okolí nenašla a souřadnice nově zakládané provozovny byly o kilometr vedle", parts: ["mobil"] },
        { text: "Naposledy použitý obchod je předvybraný i bez signálu — appka si ho pamatuje celý, ne jen jeho id", parts: ["mobil"] },
        { text: "Pokus o založení obchodu, který už v katalogu je, nabídne ten existující místo pouhé chybové hlášky", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.9.0", date: "2026-09-20", sections: [
      { title: "Přidáno", items: [
        { text: "Při zakládání obchodu stačí ukázat místo na mapě a adresa se doplní sama; hledání podle adresy hledá v zemi zvolené ve formuláři a jediný nález rovnou ukáže na mapě", parts: ["web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Vybraný obchod je vidět i s adresou a dlouhý název se nezkracuje; vedle něj je „Změnit obchod\" a „Vymazat obchod\", který zruší i zapamatovanou volbu", parts: ["web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Po opravě adresy a novém hledání se k obchodu uloží nově vybrané místo, ne souřadnice z předchozího hledání", parts: ["web", "mobil"] },
        { text: "Ručně zvolená země obchodu zůstane, i když se pak pohne značkou na mapě — a s ní i měna, ve které se k obchodu zapisují ceny", parts: ["web", "mobil"] },
        { text: "Adresa se po výběru jiného místa nemíchá s předchozí: ulice, kterou nové místo nemá, zmizí", parts: ["web", "mobil"] },
        { text: "„Použít mou polohu\" nepřepíše výsledek hledání, o které si uživatel řekl později", parts: ["web", "mobil"] },
        { text: "Poslední obchod zůstane předvyplněný i po výpadku sítě a hláška o nenalezené adrese se neukáže na místě, které adresu má", parts: ["web", "mobil"] },
      ] },
  ] },
  { version: "0.8.0", date: "2026-09-08", sections: [
      { title: "Přidáno", items: [
        { text: "Fotky zboží jdou na mobilu otevřít přes celou obrazovku a přiblížit prsty, takže je na etiketě vidět složení i drobný text", parts: ["mobil"] },
        { text: "Gramáž a objem jsou na mobilu vidět rovnou v seznamech zboží, na detailu i mezi vlastními příspěvky, ne až ve formuláři", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.7.2", date: "2026-09-07", sections: [
      { title: "Změněno", items: [
        { text: "Formulář zboží se neptá na základní jednotku „Kus / Hmotnost / Objem\": vybírá se rovnou jednotka (g/kg/ml/l) a číslo vedle ní, prázdná jednotka znamená „cena platí za celé balení\" — u rohlíku ani u lahve mléka tak není co rozhodovat", parts: ["web", "mobil"] },
        { text: "Přepínač „Prodává se na váhu\" je nově vidět vždy a po zapnutí schová gramáž celou — u váhového zboží ji server stejně nepoužije a za kg, litr, nebo kus se cena označuje až při zápisu ceny", parts: ["web", "mobil"] },
        { text: "Sekce „Názvy v jiných jazycích\" se už sama nerozbaluje u zboží, které Open Food Facts zná jen cizojazyčně, a po rozkliknutí nabídne nejdřív jazyk zvolené země (Země „Slovensko\" → slovensky); zbylé jazyky jsou za „Další jazyky\"", parts: ["web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Access token se obnovuje podle skutečné expirace, ne až po chybě: dřív appka po pár minutách nečinnosti tiše vypadala odhlášená (chybějící profil, zamlčené vlastní příspěvky), i když uživatel zůstal přihlášen", parts: ["server", "web", "mobil"] },
        { text: "Uložení profilu už nesmaže dřív nastavenou přezdívku, pokud se zároveň ukládá jiná změna", parts: ["web", "mobil"] },
        { text: "Appka po startu na mobilu už chvíli neukazuje přihlašovací formulář přihlášenému uživateli", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.7.1", date: "2026-09-06", sections: [
      { title: "Opraveno", items: [
        { text: "Změna balení na kusové zboží při úpravě položky už neuloží starou gramáž jako počet kusů (250 g → 250 ks)", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Gramáž a objem se zadávají v jednotce z obalu: před číslem se vybere g/kg (u hmotnosti) nebo ml/l (u objemu), takže „60 g\" jde opsat, místo aby se přepočítávalo na 0,06 kg — zvolená jednotka se pak u zboží i zobrazuje", parts: ["web", "mobil"] },
      ] },
  ] },
  { version: "0.7.0", date: "2026-09-05", sections: [
      { title: "Přidáno", items: [
        { text: "Varianty názvů bezkódového zboží se učí z úspěšných cenových zápisů a po potvrzení dvěma různými registrovanými uživateli pomáhají s našeptáváním i překlepy", parts: ["server", "web", "mobil"] },
        { text: "Moderátor může sloučit nahlášené duplicitní bezkódové produkty včetně jejich cen, recenzí, fotek a aliasů; původní odkaz se přesměruje na kanonický produkt", parts: ["server", "web"] },
        { text: "Po výběru obchodu je hned vidět, jaké bezkódové zboží už v něm máme, seřazené podle toho, jak často se v něm zapisuje cena — bez psaní", parts: ["server", "web", "mobil"] },
        { text: "Moderace má záložku Duplicity s dvojicemi podezřele podobného bezkódového zboží ve stejném obchodě a kategorii, bez čekání na nahlášení", parts: ["server", "web"] },
        { text: "Moderátor může opravit název bezkódového zboží pro všechny; původní název zůstane dohledatelný jako alias", parts: ["server", "web"] },
        { text: "Tlačítko „Zapsat další zboží v tomhle obchodě\" po úspěšném zápisu ceny", parts: ["web"] },
        { text: "Zboží má název ve víc jazycích: appka ukáže název v jazyce, ve kterém běží, a když v něm název nikdo nemá, sáhne po jiném jazyce a označí jej štítkem", parts: ["server", "web", "mobil"] },
        { text: "Formulář zboží upozorní, když má zboží zatím název jen cizojazyčně, a nabídne sbalenou sekci „Názvy v jiných jazycích\" — pole „Název\" zůstává vždy v jazyce appky", parts: ["web", "mobil"] },
        { text: "Fotky zboží se ukládají s jazykem obalu, ať se u složení nenabídne cizojazyčná etiketa", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Bezkódové zboží se už nespojuje globálně jen podle volného názvu: patří konkrétnímu řetězci, nebo nezávislé provozovně, a formulář proto vybírá obchod před zbožím", parts: ["server", "web", "mobil"] },
        { text: "Poslední obchod použitý pro zadání ceny se na zařízení pamatuje 30 dní, aby jej nebylo nutné vybírat při každé další položce", parts: ["web", "mobil"] },
        { text: "Našeptávání zboží najde položku i podle jednoho slova z dlouhého názvu („polévku\" najde „Dršťkovou polévku s kroupami\"), dřív takovou shodu délka názvu utopila", parts: ["server"] },
        { text: "Zboží na webu našeptává průběžně při psaní, ne až po odeslání hledání", parts: ["web"] },
        { text: "Zatím nepotvrzené zboží se v nabídce řadí až za potvrzené a je označené, ať nepotvrzený název nestojí nad zavedeným", parts: ["server", "web", "mobil"] },
        { text: "Cíl sloučení duplicit vybírá moderátor z našeptávače ve stejném obchodním rozsahu místo opisování číselného ID", parts: ["web"] },
      ] },
      { title: "Zabezpečeno", items: [
        { text: "Zakládání bezkódového zboží má strop na jednu provozovnu za den a na počet nepotvrzených položek otevřených jedním účtem naráz, aby zaplevelení katalogu nešlo škálovat časem", parts: ["server"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Po naskenování nebo zadání kódu se u nalezeného zboží na obrazovce zápisu ceny zobrazí obrázek zboží", parts: ["web", "mobil"] },
        { text: "Detail zboží z Open Food Facts, jehož kategorie neodpovídá našemu stromu, se otevře místo pádu", parts: ["server"] },
      ] },
  ] },
  { version: "0.6.3", date: "2026-09-03", sections: [
      { title: "Přidáno", items: [
        { text: "Tlačítko zpět v hlavičce mobilní appky na vnořených obrazovkách", parts: ["mobil"] },
        { text: "Appka se před opuštěním rozepsaného formuláře nebo obrazovky zeptá, jestli zahodit neuložené změny", parts: ["mobil"] },
        { text: "Ruční zadání kódu a baterka ve skeneru", parts: ["mobil"] },
        { text: "Vedlejší akce detailu zboží (upravit, nahlásit) sjednoceny do jedné nabídky", parts: ["web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Cena je na detailu zboží nejvýš, před grafem, kvalitou a recenzemi", parts: ["web", "mobil"] },
        { text: "Panel filtrů hledání na webu je na malých displejích sbalený za tlačítkem, výsledky se zobrazují jako karty", parts: ["web"] },
      ] },
  ] },
  { version: "0.6.2", date: "2026-09-03", sections: [
      { title: "Změněno", items: [
        { text: "Výsledek hledání v mobilu se zobrazuje jako karta s větší fotkou a cenou jako hlavním údajem místo řádku", parts: ["mobil"] },
        { text: "Filtry obchodu, města, kategorie a řazení v mobilním hledání jsou sbalené za tlačítkem „Filtry a řazení“ s počtem aktivních filtrů", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.6.1", date: "2026-09-02", sections: [
      { title: "Opraveno", items: [
        { text: "Dlouhý název obchodu už nelámal cenu do svislého sloupce jednotlivých znaků", parts: ["mobil"] },
      ] },
      { title: "Přidáno", items: [
        { text: "Moderace v záložce Ceny ukazuje u zboží čekajícího na zveřejnění počet chybějících komunitních potvrzení", parts: ["web"] },
      ] },
  ] },
  { version: "0.6.0", date: "2026-09-02", sections: [
      { title: "Zabezpečeno", items: [
        { text: "Formulář zpětné vazby má proof-of-work výzvu místo CAPTCHY, vrstvené limity na IP/podsíť/celkový denní počet anonymních odeslání a odkládá podezřelé zprávy do karantény místo skrytí", parts: ["server", "web", "mobil"] },
        { text: "Klientská IP se čte odolně proti podvržení hlavičky `X-Forwarded-For` (server), oprava se týká i limitu na přihlašovací kódy", parts: [] },
      ] },
      { title: "Změněno", items: [
        { text: "Anonymní zápisy se do prahu potvrzení bezkódového zboží/nového obchodu už nepočítají vůbec, dřív se všechny anonymní zápisy jednoho dne počítaly jako jedno potvrzení", parts: ["server"] },
        { text: "Poloha uživatele se před odesláním na OpenStreetMap Nominatim (reverzní geokódování) a do vyhledání obchodů v okolí zaokrouhlí na méně přesných desetinných míst, ať appka třetí straně neposílá falešně přesnou polohu", parts: ["server"] },
        { text: "Poskytovatel mapových dlaždic je konfigurovatelný, ne natvrdo v kódu", parts: ["web", "mobil"] },
      ] },
      { title: "Přidáno", items: [
        { text: "Atribuce poskytovatele mapových dlaždic přímo v mapě (dřív jen ve „O aplikaci\")", parts: ["mobil"] },
        { text: "Publikační sestavení mobilní appky teď bez podpisového klíče rovnou selže a po sestavení ověří podpis, místo aby tiše vyrobilo nepodepsaný soubor", parts: ["mobil"] },
        { text: "Záložka „Podezřelé\" v moderaci pro zprávy zpětné vazby odložené kvůli podezření na spam, s možností vrátit falešný poplach zpět do fronty", parts: ["web"] },
        { text: "K hodnocení zboží hvězdičkami lze doplnit textovou recenzi (max 1000 znaků) — zobrazuje se pod zbožím podepsaná veřejným jménem autora, jde upravit, smazat i nahlásit", parts: ["server", "web", "mobil"] },
        { text: "Výpis vlastních recenzí v „Moje příspěvky\"", parts: ["server", "web", "mobil"] },
      ] },
  ] },
  { version: "0.5.2", date: "2026-08-31", sections: [
      { title: "Opraveno", items: [
        { text: "Hledání zboží a Moje příspěvky (Zboží, Ceny, Úpravy) u položek s fotkou opravdu fungují — oprava ve verzi 0.5.1 chybu ještě neodstranila", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.5.1", date: "2026-08-30", sections: [
      { title: "Opraveno", items: [
        { text: "Hledání zboží a záložky Zboží/Ceny v Mých příspěvcích už nekončí chybou u položek s fotkou nebo obrázkem z Open Food Facts", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.5.0", date: "2026-08-30", sections: [
      { title: "Přidáno", items: [
        { text: "Miniatura zboží (vlastní fotka, jinak Open Food Facts) ve výsledcích hledání a při zápisu ceny", parts: ["server", "web", "mobil"] },
        { text: "Zpětné datum ceny („Kdy jsi cenu viděl(a)\") při zápisu ceny", parts: ["mobil"] },
        { text: "Založení zboží bez čárového kódu a rovnou zápis ceny ze záložky Hledat", parts: ["mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Hodnocení kvality zboží je hvězdičky 1–5 (5 nejlepší) místo školní známky 1–5", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Přihlášení přepíná na zadání kódu hned po odeslání, ne až po odpovědi serveru, a odeslání e-mailu už neblokuje request", parts: ["server", "web", "mobil"] },
        { text: "Kalendář při zápisu ceny respektuje zvolený jazyk appky (dny, měsíce, první den týdne) místo pevné angličtiny", parts: ["web"] },
        { text: "Zpětně zapsaná cena a platnost akční ceny se už neposouvají o den kvůli časovému pásmu", parts: ["web"] },
        { text: "Datum platnosti akční ceny a relativní datum („před 3 dny\") na mobilu respektují zvolený jazyk appky", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.4.0", date: "2026-08-29", sections: [
      { title: "Přidáno", items: [
        { text: "Fotka zboží a fotka etikety rovnou při zakládání nového zboží, obě nepovinné", parts: ["server", "web", "mobil"] },
        { text: "Odkazy na aditiva (E-čka) konkrétního zboží z Open Food Facts na detailu zboží", parts: ["server"] },
        { text: "Našeptávání řetězce podle názvu při zakládání/úpravě obchodu, výběr předvyplní název obchodu", parts: ["server", "web", "mobil"] },
      ] },
  ] },
  { version: "0.3.0", date: "2026-08-28", sections: [
      { title: "Přidáno", items: [
        { text: "Předvyplnění zboží z Open Food Facts při skenu/zadání čárového kódu, který appka ještě nezná, s atribucí zdroje na detailu zboží", parts: ["server", "web", "mobil"] },
        { text: "Verze appky viditelná pod titulkem na záložce Nastavení", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.2.1", date: "2026-08-28", sections: [

  ] },
  { version: "0.2.0", date: "2026-08-27", sections: [
      { title: "Přidáno", items: [
        { text: "Nepovinná platnost akční ceny od–do — po vypršení zmizí z aktuálních cen, historie v grafu zůstává beze změny", parts: ["server", "web", "mobil"] },
        { text: "Nepovinná URL obchodu na jeho stránku u řetězce", parts: ["server", "web", "mobil"] },
        { text: "Hledání zboží podle čárového kódu, ne jen podle názvu", parts: ["server", "mobil"] },
        { text: "Verze appky viditelná v patičce webu a v „O aplikaci\" v mobilu, s odkazem na seznam změn — web na `/changelog`, appka na „Novinky\"", parts: ["server", "web", "mobil"] },
      ] },
      { title: "Změněno", items: [
        { text: "Zápis ceny je v appce schovaný za tlačítkem — appka slouží i lidem, co jen hledají ceny poblíž", parts: ["mobil"] },
        { text: "Filtry hledání (obchod/město/řazení) přežijí přepnutí záložky", parts: ["mobil"] },
        { text: "Zvětšená ikona v hlavičce webu, srovnaná tlačítka na stránce přihlášení pod sebe", parts: ["web"] },
      ] },
      { title: "Opraveno", items: [
        { text: "Mapa obchodu jde posunout prstem a umí vybrat obchod ze značek", parts: ["mobil"] },
        { text: "Pád appky bez FINE oprávnění při zjišťování polohy", parts: ["mobil"] },
        { text: "Vykreslení mapy na starém místě po skrytí/zobrazení klávesnice", parts: ["mobil"] },
      ] },
  ] },
  { version: "0.1.0", date: "2026-08-24", sections: [
      { title: "Přidáno", items: [
        { text: "První testovací nasazení (interní testování, ne veřejné spuštění) — hledání zboží a obchodů, zápis a přehled cen, vývoj v čase a srovnání napříč obchody, OTP přihlášení, samoobslužné smazání účtu", parts: ["server", "web", "mobil"] },
      ] },
  ] },
];
