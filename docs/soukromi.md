# Soukromí

Cíl aplikace není sledovat, kdo kde nakupuje — cílem je, aby co nejvíc lidí mělo přehled
o cenách. To je v přímém napětí s tím, že reputační systém potřebuje vazbu příspěvek →
uživatel. Tento dokument shrnuje, jak se ten rozpor řeší v datovém modelu, ne až v UI.

## Poloha se nikdy neukládá jako GPS uživatele

Mobil zjistí polohu lokálně a pošle **dotaz** `nearbyStores(lat, lon, radius)` — GraphQL
query, ne mutace. Klient posílá syrovou hodnotu z geolokace; **zaokrouhlení na 3 desetinná
místa (~110 m) dělá server** (`StoreGraphQlController.nearbyStores`, `Coordinates.round`).
Server odpoví seznamem provozoven a **souřadnice nikam nezapisuje** — ani do access logu
(GraphQL má vše v POST body, to se neloguje). S cenovým záznamem (`price_observation`) odchází
jen `store_id`.

**Malý okruh a zaokrouhlení: proč se to nebije.** Dřív tu stálo, že zaokrouhlení je „při
rádiusu 3–25 km pod rozlišovací schopnost výsledku". Od 2026-09 si okruh volí uživatel
v Nastavení už od 200 m (`NearbyRadiusStore`), a tam to neplatí: mřížka 0,001° je 111 m na
šířce a ~71 m na délce (50° s. š.), takže se střed hledání může posunout až o ~66 m — u okruhu
200 m třetina poloměru, a uživateli by mohl vypadnout obchod, ve kterém právě stojí.

Řešení **nezeslabuje zaokrouhlení**: server hledá v okruhu zvětšeném o tuhle chybu
(`ROUNDING_SLACK_M`) a klient pak seznam dofiltruje a seřadí podle SKUTEČNÉ vzdálenosti, kterou
si spočítá sám (`ui/common/GeoDistance.kt`). Přesná poloha tedy dál neopouští zařízení, server
vidí pořád jen zaokrouhlený bod, a přitom nic nevypadne. Vzdálenost u položek v seznamu proto
počítá výhradně klient — kdyby ji počítal server, byla by o desítky metrů vedle.

**Proč appka od 2026-09 žádá i o přesnou polohu.** Do té doby měla jen `ACCESS_COARSE_LOCATION`
jako vědomé omezení. Měřením v emulátoru se ukázalo, že Android přibližnou polohu snapuje na
mřížku o hraně kolem dvou kilometrů — appka dostávala bod **1,5 km vedle**. To neznesnadňovalo
jen hledání v malém okruhu; stejně tak byly o kilometr vedle souřadnice PROVOZOVNY nastavené
tlačítkem „Použít mou polohu", tedy trvalý údaj pro celou komunitu. `ACCESS_FINE_LOCATION` je
proto v manifestu vedle coarse a systémový dialog nechá uživatele vybrat „Přesná"/„Přibližná".
Na pravidlech výš to nemění nic: poloha se dál nikam neukládá, serveru se posílá zaokrouhlená
a přesná hodnota nikdy neopustí zařízení. Kdo povolí jen přibližnou polohu, appku používá dál —
jen mu řekne, proč v okruhu pár set metrů nic nenašla, a doporučí širší okruh.

Mobil si přesnou polohu drží **jen v paměti ViewModelu** po dobu zobrazeného výběru
(`PriceEntryViewModel`) — potřebuje ji pro „hledat v širším okolí" a pro nabídku z OSM, aby se
nečekalo na další GPS fix. Do `SharedPreferences` ani nikam jinam se nezapisuje.

Souřadnice **provozovny** (`core.store.lat/lon`) jsou veřejný fakt, ne osobní údaj —
je to totéž, co je na ceduli u vchodu. Osobní údaj by vznikl teprve spojením souřadnic
s konkrétním uživatelem a časem, a to se v datovém modelu nikde neděje.

Stejné pravidlo platí pro **geokódování adresy při zakládání obchodu** (`geocodeAddress`,
backend `GeocodingService`): dotaz na OpenStreetMap Nominatim jde VŽDY ze serveru, nikdy
z mobilu nebo z prohlížeče — kdyby appka volala Nominatim přímo z klienta, šla by mu přímo
IP uživatele (a u mobilu i síťové metadata operátora), přesně to, čemu se `nearbyStores`
výše vyhýbá. Odpověď se do `core.store` nekopíruje celá — jen lat/lon a `osm_ref`
**zvoleného** kandidáta, s `geo_source = 'OSM'` jako značkou původu.

**Nabídka provozoven z OpenStreetMap (`nearbyOsmStores`, `OverpassPoiService`) podléhá témuž
pravidlu** — dotaz na Overpass jde výhradně ze serveru a se souřadnicemi zaokrouhlenými na
3 desetinná místa, stejně jako `nearbyStores`. Zaokrouhlená poloha je zároveň klíč cache, takže
ven jde přesně to, co se cachuje. Odpověď se nikam neukládá; do `core.store` se dostane až to,
co uživatel potvrdí ve formuláři (`docs/datovy-model.md`, pravidlo 1). Varianta kolem adresy
(`osmStoresAtAddress`, zakládání obchodu z účtenky) posílá Nominatimu a Overpassu adresu
OBCHODU z hlavičky účtenky, ne polohu uživatele, a taky jen ze serveru.

**Země mobilní sítě zůstává v telefonu.** Mobil ji čte bez oprávnění
(`ui/common/NetworkCountry.kt`) a použije jen k výchozím volbám. Neukládá ji, neloguje a na server
neposílá, ani s účtenkou: zemi a měnu účtenky určuje jen její text. Na server se dostane až země,
kterou uživatel uloží u nového obchodu nebo potvrdí v nabídce přepnutí. Zapamatuje se jen
odmítnutá nabídka, a to v telefonu.

**Opačný směr (`reverseGeocode`, tlačítko „Použít mou polohu" při editaci obchodu) platí
stejně** — parametrem je tady rovnou poloha UŽIVATELE, ne adresa obchodu, takže je pravidlo
„jen ze serveru" o to důležitější. Dotaz jde výhradně z `GeocodingService`, souřadnice se
nikam nezapisují a jsou v POST body, které se neloguje. Server navíc souřadnice před dotazem
na Nominatim zaokrouhlí na 4 desetinná místa (~11 m, `Coordinates.round`) — hluboko pod
přesností mobilního GPS fixu, takže se nic reálného neztrácí, jen zmizí falešná sub-metrová
přesnost posílaná třetí straně. **Klienti souřadnici posílají syrovou** — tu samou hodnotu
totiž zároveň používají jako souřadnici PROVOZOVNY (`manualLat`/`manualLon` → `core.store`),
tu zaokrouhlit nesmí (viz výš). Výpadek Nominatimu vrací prázdná pole, nikdy chybu — editace
obchodu nesmí spadnout kvůli nedostupnému externímu serveru.

Zaokrouhlení samo o sobě soukromí moc nepřidá — na budovu se trefí 11 i 110 m a Nominatim
navíc vidí IP **serveru**, ne uživatele, což je ta skutečná ochrana. Přínos je jinde:
nepředstírat třetí straně přesnost, kterou appka ani nemá, a mít zaokrouhlenou hodnotu jako
konzistentní cache klíč.

### EXIF nahrané fotky se strhává na serveru, ne spoléhá na klienta

Fotka z mobilu v EXIF běžně nese přesnou GPS polohu, kde vznikla — přijetí souboru tak, jak
přišel, by tiše prolomilo záruku „poloha uživatele se nikdy neukládá" výš, jen jinou cestou
(souborem na disku místo databázového sloupce). `ImageProcessingService` (backend) to řeší
**překreslením z pixelů**: nahraná fotka se dekóduje do `BufferedImage` a znovu zapíše jako
JPEG — výstup tak nikdy neměl žádná metadata, natož EXIF GPS, protože vzniká z pixelů, ne
kopírováním/úpravou vstupního souboru. Je to vědomě jiný přístup než „smaž EXIF tagy" (selektivní
mazání by šlo zapomenout rozšířit o nově přidaný tag); tady výstup prostě nemá kudy metadata
dostat. EXIF `Orientation` se přečte a promítne do otočení PŘED tímhle překreslením, aby fotka
z mobilu nezůstala ležet na boku.

### Mapové dlaždice — vědomá výjimka z pravidla „jen ze serveru"

Mapa nad OpenStreetMap (`frontend/shared/map-tiles.ts` + `shared/location-map.ts` — Leaflet,
`mobile/ui/common/MapConfig.kt` + `OsmMapView.kt` — osmdroid) na rozdíl od geokódování stahuje
dlaždice **přímo z prohlížeče/appky** (výchozí poskytovatel `tile.openstreetmap.org`,
konfigurovatelný — na mobilu přes `KVALITACENA_MAP_TILE_URL`, na webu zatím jen editací
`map-tiles.ts`) — OSM (nebo jiný nakonfigurovaný poskytovatel) tak vidí IP uživatele, přesně
to, čemu se `geocodeAddress`/`reverseGeocode`/`nearbyStores` výš vyhýbají. Proxování dlaždic
přes backend by šlo — oficiální OSM tile usage policy proxy nedoporučuje, ale nezakazuje ji,
za podmínek správného cacheování a identifikace — appka se do toho zatím nepouští, protože by
to znamenalo provozovat vlastní cache vrstvu navíc. Zmírnění je proto jen v UI: mapa (a tedy
i stahování dlaždic) se vytvoří až po explicitním kliknutí na „Zobrazit mapu", nikdy
automaticky při načtení stránky/obrazovky. Platí to i pro polohu, kterou formulář obchodu
dohledá sám nebo převezme z nabídky OSM: mapu jen připraví. Kdo chce, zapne si v Nastavení
„Otevírat mapu automaticky" (výchozí vypnuto, volba zůstává v zařízení — web
`AutoOpenMapService`, mobil `AutoOpenMapStore`); popisek volby říká, že tím OSM uvidí IP
i zobrazenou oblast. Na rozdíl od zbytku dokumentu tahle výjimka není
beze zbytku vyřešená, jen vědomě přijatá a zapsaná, ať se na ni nezapomene při případné budoucí
revizi. Atribuce poskytovatele je v mapě samotné na obou klientech (web: roh Leaflet mapy;
mobil: `CopyrightOverlay`, čte se z aktivního tile source, takže se s výměnou poskytovatele
mění sama) — to je jiná věc než atribuce OSM/ODbL DAT (souřadnice provozoven, geokódování),
která zůstává v „O aplikaci"/podmínkách i po výměně tile serveru.

Tlačítko „Na mou polohu" (mobil, `ui/common/OsmMapView.kt` — `MyLocationButton`, jen
v editovatelném `LocationMap`) tuhle výjimku o kousek zostřuje: appka mapu vycentruje přímo na
uživatele, takže dlaždice, které si klient stáhne, prozradí OSM jeho okolí přesněji než dřív
(kdy appka poslala jen tolik dlaždic, kolik uživatel sám odscrolloval/oddoomoval od výchozího
středu ČR). Poloha samotná jde přes stejný jednorázový `getCurrentLocation` jako „Použít mou
polohu"/„Najít v okolí" jinde v appce (žádný průběžný odběr, nikam se neukládá) — mapa se
značkami obchodů (`StoreMap.kt`) souřadnice uživatele naopak vůbec nevidí, výřez je jen
z bounding boxu obchodů.

### Lokální AI (plánováno) je opačný případ než mapové dlaždice

U dlaždic výš appka vědomě připouští, že OSM uvidí IP uživatele. Plánovaná AI (`docs/ai.md`) — čtení
čísel z fotek, předfiltr moderace, kontrola textů — jde přesně opačným směrem: model běží u
provozovatele appky (lokální PC), takže fotky ani texty uživatelů neopouští appku vůbec, žádné
třetí straně. Verdikt je navíc vždy jen poradní, nikdy sám nerozhoduje — viz `docs/ai.md`, „AI nikdy
nerozhoduje".

**Výjimka: agent nálezů ke zboží volá hostovaný model** (DeepSeek, záloha Claude —
`docs/upozorneni.md`, `docs/ai.md`, „Upozornění ke zboží"). Je to slučitelné s pravidlem výš jen
proto, že do modelu jdou výhradně veřejné položky z úředních zdrojů a veřejné výsledky testů —
nic z appky: žádný katalog, ceny, účtenky, fotky, texty ani nic z `auth.*`. Proces modelu
nedostane ani token appky (`KC_*` se mu z prostředí odebírá).

**Stejná výjimka platí pro agenta akčních letáků** (`docs/letaky.md`, „AI a soukromí“). Do
vision modelu jde jen veřejný leták obchodu (stažený ze zdroje, který nastavil admin, nebo
nahraný moderátorem) a seznam řetězců. Moderátor, který leták schválil, je uložený jen interně
(`ai.leaflet.approved_by_user_id`) a veřejně se neukazuje. Oznámení akce nemá žádného
veřejného autora, stejně jako cenový zápis.

### Upozornění na vlastní zboží

Kdo má zboží, ke kterému vyšel nález (stejný EAN), má se to dozvědět — bez ohledu na zemi
zdroje a ve svém jazyce. Dřívější pravidlo „žádné upozornění podle toho, co koupil" se proto
mění takto (rozhodnutí provozovatele 2026-12):

- **Počítá server na vyžádání a nic neukládá.** `myNoticeMatches` spojí aktivní nálezy
  s potvrzenými vazbami se zbožím z vlastních zápisů cen přihlášeného uživatele (jen dokud je
  vazba observace → uživatel živá, po pseudonymizaci za 180 dní zboží z výpočtu vypadne) a z
  potvrzených řádků jeho účtenek. Výsledek se nikam nezapisuje, nevzniká profil „co kdo má".
- **Co už uživatel viděl, ví jen klient** (`since` z localStorage/SharedPreferences, na webu
  i v mobilu zvlášť pro každý účet) — server nemá záznam o přečtení. Novost se počítá od
  okamžiku shody (`OwnNoticeMatch.matchedAt` = novější ze zveřejnění a potvrzení vazby, server
  ho odvodí z `core.product_notice_link.confirmed_at`), takže i vazba potvrzená až po zveřejnění
  uživatele upozorní. Anonymní dotaz dostane chybu, ne prázdný seznam — jinak by prošlý token
  posunul čas přečtení přes skutečné nálezy.
- **Žádný push přes Google ani e-mail.** Web: odznak a sekce „Týká se tvého zboží". Mobil:
  WorkManager se jednou denně zeptá serveru (jen přihlášený) a ukáže lokální notifikaci —
  stejný vzor jako upozornění o zpracování účtenek; kanál jde v systému vypnout.
- Model ani agent se k tomu nedostanou — je to čistě dotaz aplikace nad vlastními daty
  uživatele, která už server má.
- **Telefon si pamatuje jen čas poslední kontroly, čas posledního zobrazení a id už
  oznámených upozornění** (SharedPreferences, `mobile/.../notice/NoticePrefs.kt`), vázané na
  účet — po přihlášení jiného účtu se vynulují. Po odhlášení zmizí i už zobrazené oznámení.
  Oznámení na zamčené obrazovce neříká název
  zboží ani titulek (veřejná verze oznámení), aby neprozradilo, co uživatel kupuje.

## Retence vazby observace → uživatel: 180 dní

| Fáze | Doba | Co je uloženo |
|---|---|---|
| Aktivní | 0–180 dní | `price_observation.submitter_id` plně |
| Pseudonymizovaná | 180 dní+ | `submitter_id = NULL`, zůstane jen `submitter_cohort` (reputační pásmo) a `frozen_weight` |

180 dní je nejdelší okno, které potřebuje detekce anomálií a řešení sporů o cenu. Reputace
tím netrpí, protože se počítá jako průběžně aktualizovaný čítač s exponenciálním útlumem
(viz `docs/reputace.md`), ne z historie jednotlivých událostí — smazání vazby na starou observaci
tedy reputaci nijak nemění.

Pro uživatele to znamená: „moje příspěvky" ukazují jen posledních 180 dní. To je vlastnost,
ne omezení — starší nákupy už o něm nikdo nedohledá.

Stejné okno platí pro `core.product_alias_confirmation.user_id`: potvrzení varianty názvu
vzniká jen s cenovou observací registrovaného uživatele, denní job po 180 dnech vazbu v obou
tabulkách nuluje a `ON DELETE SET NULL` totéž zajistí při smazání účtu. Samotný alias a jeho
stav zůstávají jako sdílený katalogový údaj; po pseudonymizaci už z nich nejde určit, kdo jej
potvrdil. Poslední obchod, který formulář předvyplní, server jako historii vůbec neukládá — web
i mobil si drží jen jeho ID lokálně v zařízení a po 30 dnech je smažou.

### Výjimka: hodnocení kvality zboží vazbu nepseudonymizuje

`core.product_review.user_id` (hvězdičky 1–5, volitelně text — viz `docs/datovy-model.md` a
`docs/reputace.md`) je jediné místo v `core.*`, kde tohle pravidlo neplatí. Bez trvalé vazby by
nešlo vynutit „jedno hodnocení na uživatele a produkt" (unikátní index `(product_id, user_id)`).
Je to vědomé zhoršení, ne přehlédnutí — zmírněné třemi věcmi:

- **Ven přes API jde jen agregát hvězdiček** (`ProductQuality.average`/`count`), nikdy seznam
  „kdo co ohodnotil" — `user_id` se z DB nedostane ven ani nepřímo. **U TEXTU platí od podepsané
  recenze výjimka z výjimky, viz „Podepsaná recenze" níž** — `authorPublicUid`/`authorName` jde
  ven záměrně, `user_id` (databázové) stále ne.
- **`ON DELETE CASCADE`, ne `SET NULL`** — smazání účtu hodnocení (hvězdičky i text) rovnou
  odstraní, na rozdíl od `price_observation.submitter_id`, kde observace zůstávají jako
  pseudonymizovaná statistika ve veřejném zájmu. Hodnocení bez vlastníka nemá tenhle veřejný
  zájem, který by odůvodnil přežití záznamu po smazání účtu.
- **`pg_dump --schema=core` musí sloupec vynechat nebo hashovat** — jinak „čistý" export
  (`docs/datovy-model.md`) tiše prolomí záruku z tohoto dokumentu. GDPR export (`GET
  /api/me/export`, `AccountService.exportData`) hodnocení kvality včetně textu obsahuje,
  výmaz (`POST /api/me/delete` níže) ho kaskádou maže spolu s účtem.

### Podepsaná recenze — první veřejný typ s viditelným autorem

Recenze je **první místo v celé appce, kde autor vyleze z API na veřejném typu** — `Query
.productReviews`/`Query.myReviews` vrací `authorPublicUid`/`authorName`
(`PublicNameRenderer`) u KAŽDÉHO čtenáře, ne jen moderátorovi. Dosud platilo, že autor se
objevuje výhradně v moderátorském pohledu (`FlaggedRecordItem.authorHandle`), gatovaný rolí
(„Identita bez osobních údajů" výš) — nepodepsaná recenze by ale byla nedůvěryhodná (kdokoli by
mohl psát pod cizí jméno bez možnosti ověřit, kdo skutečně píše), takže tohle rozhodnutí je
vědomá, ne přehlédnutá výjimka. Zmírněná stejně jako zbytek identity v appce:

- **Nikdy databázové `id`, vždy `public_uid`** — stejné pravidlo jako všude jinde v API, autora
  recenze nejde počítat ani hádat podle sekvenčního čísla.
- **`authorName` je vykreslený handle nebo veřejná přezdívka, nikdy reálné jméno** — má-li autor
  vyplněnou přezdívku (`display_name`) A je viditelná podle profilové matice
  (`UserProfileService.isFieldVisible`, „Profil uživatele a viditelnost" níž), appka ukáže
  „{přezdívka} #{handle_number}" (číslo dolepené kvůli unikátnosti — dva uživatelé se stejnou
  přezdívkou jdou u recenzí odlišit); jinak lokalizovaný handle jako všude jinde.
- **Vykreslení je vždy server-side** (`PublicNameRenderer`) podle jazyka ČTENÁŘE, ne autora —
  klient handle skládat nesmí (`docs/lokalizace.md`, „Handle: strukturovaně kvůli gramatickému
  rodu").
- **Smazání účtu recenzi (hvězdičky i text) odstraní kaskádou** — na rozdíl od
  `FlaggedRecordItem.authorHandle`, kde smazaný autor prostě zmizí z pole (`authorPublicUid`
  je tam nullable), veřejná recenze bez majitele nedává smysl a zmizí celá.

### Druhá výjimka: uživatelská vrstva nad globálními daty vazbu nepseudonymizuje

`core.product_user_edit`/`core.store_user_edit.user_id` (MVP — viz `docs/datovy-model.md`,
"Uživatelská vrstva nad globálními daty") je druhé místo v `core.*`, kde 180denní pravidlo
neplatí. Bez trvalé vazby by uživateli po půl roce tiše zmizely jeho vlastní opravy (název,
gramáž, adresa) — patch by se přestal zobrazovat, protože ho backend neumí spárovat s
žádným viewerem. Zmírněné stejně jako u `product_review` výš:

- **Ven přes API jde jen efektivní hodnota** (globální nebo přepsaná patchem, podle toho, kdo
  se ptá) — seznam "kdo co upravil" v API neexistuje.
- **`ON DELETE CASCADE`** — smazání účtu patch rovnou odstraní, záznam se vrátí na globální
  hodnotu. Stejná úvaha jako u `product_review`: uživatelova pracovní data nemají po
  smazání účtu veřejný zájem, který by zdůvodnil přežití (na rozdíl od `price_observation`).
- **`pg_dump --schema=core` musí sloupec `user_id` vynechat nebo hashovat** stejně jako u
  `product_review.user_id` — jinak "čistý" export tiše prolomí tuhle záruku.
- Až vznikne skutečný GDPR export/výmaz (níže), vlastní patche do něj patří stejně jako
  cenové záznamy a hodnocení kvality.

## Účtenky — soukromý přehled nákupu, ne komunitní obsah

Účtenka (`core.receipt`, `docs/datovy-model.md`, „Účtenky") je jiná liga než fotka regálu:
nese čas, místo a celý obsah jednoho nákupu konkrétního člověka. Pravidla:

- **Nikdy veřejná.** Obrázky účtenky nejsou v `core.media` a nejdou přes veřejné, dlouze
  cachované `GET /api/media/{id}` — mají vlastní úložiště (`MediaStorage`, prefix
  `receipts/`) a vlastní endpoint `GET /api/receipts/{id}/images/{seq}`, který obslouží jen
  vlastníka a stroj zpracovávající účtenky (`Cache-Control: private, no-store`). V GraphQL
  vidí účtenku a její řádky výhradně vlastník, moderátor ne.
- **Souhlas před prvním odesláním, verzovaný.** Klient ukáže, že účtenku zpracuje provozovatel
  appky na svém počítači (`docs/ai.md`, „Kde to běží"), a bez zaškrtnutí nic neodešle. Verze
  textu (`app.receipt.consent-version`) se ukládá ke každé účtence (`consent_version`) — změna
  zpracovatele (typicky cloudová AI) znamená novou verzi, nové zaškrtnutí a změnu zásad
  s předstihem, ne tichou výměnu enginu. Zvlášť a **volitelně** se uživatel rozhoduje, jestli
  si provozovatel smí obrázky účtenky ponechat pro zlepšení rozpoznávání (`archive_consent`).
- **Citlivé údaje se zakrývají na zařízení.** Číslo platební karty, věrnostní karta, jméno
  pokladní — klient před odesláním nabídne zakrytí, maska se vypálí do pixelů
  v telefonu/prohlížeči, na server zakrytý obsah vůbec nedorazí. Výchozí návrh je pás přes
  spodek poslední části (mobil 25 %, web 20 % výšky — klient text nečte, takže „pod celkovou
  částkou" jen odhaduje podle pozice). Proto se v kontrole kreslí jako **návrh**: průsvitná
  šrafa s obrysem, pod kterou je obsah vidět, ne černě — u účtenek, kde dole nic citlivého
  není, by černý pás tiše zakryl položky. Uživatel ho posune, zvětší za roh, smaže, nebo
  přepínačem „Zakrýt" u části nebo v editoru vypne (masky zůstanou, jen se nevypálí; nově
  nakreslené zakrytí přepínač zase zapne). Výchozí stav je
  zakryto: kdo na návrh nesáhne, odešle ho začerněný.
  Server navíc obrázek překreslí z pixelů stejně jako fotky (EXIF výš) a worker řádky
  s kartou/věrnostním číslem zahodí jako druhou pojistku — ze strukturovaného výsledku
  i ze syrového textu (`ai.receipt_job.raw_text`): ten se ořízne za řádkem s celkovou
  částkou (`parse.server_text`), bez něj se neposílá vůbec, a řádky s maskovaným číslem
  karty vypadnou i nad ním.
- **Věrnostní karta se ukládá jen jako ano/ne u účtenky.** Volba „S kartou / Bez karty"
  v detailu účtenky (`core.receipt.loyalty_card_used`, nevyplněno = odhad z účtenky) určí,
  jestli se slevy zapíšou jako klubové, nebo akční ceny (`docs/datovy-model.md`, „Účtenky"). Seznam karet, které
  člověk má, server nikdy nedostane: poslední volbu pro řetězec si pamatuje jen klient
  (`ReceiptPrefs` na mobilu, `localStorage` na webu) a předvyplní ji u další účtenky
  z téhož řetězce.
- **Obrázky mají krátkou retenci, text ne.** Obrázky se mažou `app.receipt.image-retention-days`
  (30) dní po zpracování (`ReceiptImageRetentionService`, denní job) — u účtenek s
  `archive_consent` až poté, co si je provozovatel stáhl do lokálního archivu (nejvýš o
  `archive-grace-days` později). Hlavička a řádky účtenky zůstávají jako vlastní přehled
  nákupu po dobu života účtu — **třetí výjimka z 180denní pseudonymizace** stejného typu jako
  `product_review` a `product_user_edit` výš: bez vazby na vlastníka by přehled neměl smysl.
  Zmírnění stejné: nikdy ven přes API cizímu, `ON DELETE CASCADE`, `pg_dump --schema=core`
  musí `owner_user_id` vynechat nebo hashovat.
- **EAN z řádku jde do Open Food Facts jen sám.** Při zpracování účtenky se server na EAN,
  který katalog nezná, zeptá OFF (`ReceiptMatchingService.offCandidate`, přes stejnou cache
  a rate limit jako sken). Odchází jen veřejný kód zboží — nic o účtence, nákupu ani
  uživateli. Dotaz vzniká i bez další akce uživatele, jen nahráním účtenky.
- **Cenové zápisy z účtenky jsou běžné observace.** Vznikají jen potvrzením vlastníka (`docs/ai.md`,
  „AI nikdy nerozhoduje"), pseudonymizují se po 180 dnech jako každé jiné a smazání účtenky
  je nesmaže (stejná úvaha jako výmaz účtu — sdílená komunitní data). `receipt_line_id` na
  observaci se smazáním účtenky nuluje (`ON DELETE SET NULL`). Protože účtenka drží vlastníka
  po celý život účtu, maže denní pseudonymizační job (`PseudonymizationService`) po 180 dnech
  **obě půlky vazby** — `price_observation.receipt_line_id` i `receipt_line.observation_id` —
  jinak by šel autor ceny dohledat přes účtenku. Řádek zůstane potvrzený a zamčený
  (`ReceiptLine.isConfirmed`, v API `ReceiptLine.confirmed`), znovu ho potvrdit nejde.
  **Zbytkové riziko, vědomě přijaté:** dokud účtenka existuje, jde pseudonymizovanou cenu
  s řádkem účtenky spojit přes hodnoty (zboží + obchod + čas nákupu + cena). Úplné odstranění
  by znamenalo mazat z účtenky obsah, kvůli kterému ji vlastník má (třetí výjimka výš).
  Zmírnění je stejné jako u ní: účtenka nikdy nejde přes API k cizímu a export pro třetí
  stranu musí `owner_user_id` vynechat nebo hashovat.
- **Zveřejnit jde celý nákup, ne jen spárované řádky** (`docs/reputace.md`, „Zboží z účtenky").
  Ceny vznikají dál jen potvrzením vlastníka a jsou to běžné pseudonymizované observace. Větší
  objem zvětšuje otisk jednoho nákupu (víc cen se stejným obchodem a časem nákupu), ale autor
  ceny není veřejně vidět a agregáty jednotlivé observace nevypisují, takže zbytkové riziko výš
  se kvalitativně nemění. Zboží z účtenky nese jen čitelný název řádku, nikdy nic o kupujícím.
  Hlas pro dopárování (`core.product_merge_vote`) se po 180 dnech zbaví autora stejně jako
  potvrzení označení.
- **Nespárované řádky jiných lidí se nikomu neukazují.** Když se později naučí mapování názvu
  z účtenky (`core.product_store_label`), server nespárovaný řádek jen přepne na návrh; vlastník
  dostane upozornění a cenu potvrdí sám. Do sdíleného katalogu jde jen samotné označení
  obchodu (`ROHLIK TUK 43G` → zboží), ne kdo a kdy ho koupil — `product_store_label_confirmation
  .user_id` se po 180 dnech nuluje stejně jako u aliasu.
- **Kurátor označení vidí jen agregát.** Provozovatel v `tools/uctenky/curate.py`
  (`/api/curator/**`, token `LABEL_CURATOR`) vidí nespárovaná označení **seskupená podle
  označení a rozsahu**: řetězec, u samostatné prodejny prodejna. K tomu počet výskytů a den,
  kdy se objevilo naposledy. Nevidí účtenku, uživatele, čas nákupu ani obrázek. Mapování
  od provozovatele nezapisuje nikomu cenu, nespárované řádky jen přepne na návrh jako výš.
  Čitelný název, který vznikl lokálním modelem (`docs/ai.md`), zůstává na stejném stroji
  jako OCR, nic dalšího se nikam neposílá.
- **Z hlavičky do katalogu obchodů jen přes formulář.** „Obchod tu není — přidat nový"
  předvyplní formulář nového obchodu názvem, adresou a IČO z hlavičky účtenky — to jsou údaje
  prodejce, ne kupujícího. Do veřejného `core.store` se dostane jen to, co uživatel ve
  formuláři nechá a uloží; účtenka, čas nákupu ani obrázek se s obchodem nespojují
  (`docs/stav-implementace.md`, „Účtenky").
- **Adresa prodejny z patičky — jediná výjimka z „z patičky jen datum a součet".** COOP
  tiskne do hlavičky sídlo družstva a IČO sdílí všechny jeho prodejny, takže prodejnu
  pozná jen podle bloku platebního terminálu pod celkovou částkou. Profil `coop`
  (`tools/uctenky/profiles/coop.py`) z něj vezme výhradně název prodejny, ulici, PSČ
  a město. Jsou to údaje prodejce stejně jako hlavička. Čtení končí na řádku IČO/terminálu
  nebo na prvním řádku s maskovaným číslem karty. Do syrového textu se patička dál
  nedostane (`parse.server_text`). Když uživatel blok zakryje (výchozí návrh zakrytí je pás
  přes spodek poslední části, viz výš) nebo platí hotově, adresa se nepošle a obchod vybere
  sám. Vypnutý přepínač „Zakrýt" nezakryje nic, adresa pak odejde.
- **Stroj nemá identitu uživatele.** Stroje se přihlašují strojovým tokenem
  (`auth.api_token`, v DB jen SHA-256), ne účtem člověka, a každý token má jen jeden scope.
  Worker (`RECEIPT_WORKER`) vidí obrázky ve frontě a zapisuje vytěžený text, nic víc.
  Kurátor označení (`LABEL_CURATOR`, `tools/uctenky/curate.py`) vidí jen agregovaná
  nespárovaná označení (viz výš) a zapisuje mapování označení → zboží
  (`core.product_store_label`). Cenu nezapisuje žádný z nich.
- **Čekající cena zůstává v zařízení a patří účtu, který ji zapsal.** Fronta cen zapsaných bez
  signálu (`price/PendingPriceStore`) drží čárový kód nebo id zboží, obchod, ceny, čas zápisu
  a `publicUid` účtu — **žádnou polohu**. Po odeslání se položka smaže; pod jiným účtem ani
  anonymně neodejde. Na server jde s ní náhodné id odeslání (`client_submission_id`, kvůli
  opakování bez zdvojení) — nové pro každou zapsanou cenovku, ne pro zařízení ani účet, takže
  dva zápisy téhož člověka nespojí; v API se nikde nevrací. Vedle ní si zařízení pamatuje obchody, které už vidělo (`price/StoreCache`)
  — jen to, co server o obchodech veřejně vrací, ne polohu, se kterou se na ně ptalo. Vzdálenost
  k nim se bez signálu počítá v zařízení z aktuální polohy a nikam se neposílá.
- **Čekající účtenka patří účtu, který ji zařadil.** Mobilní fronta (offline odeslání) si
  k účtence uloží `publicUid` přihlášeného účtu (`sub` z access tokenu); po odhlášení
  a přihlášení někoho jiného v témže telefonu se účtenka neukáže ani neodešle, dokud se
  vlastník nepřihlásí zpátky — nákup jednoho člověka nesmí skončit v účtu druhého. Totéž platí
  pro rozpracovaný koncept ještě před zařazením: nese `publicUid` účtu, který ho fotí, a když
  snímání nebo kontrolu otevře jiný přihlášený účet, nafocené díly se zahodí
  (`draftClaim`, `ReceiptDraftStore.claimFor`) — jinak by je druhý účet odeslal jako svou
  účtenku, vlastník fronty se totiž určuje až při zařazení. Koncept bez vlastníka (z verze
  appky před touto pojistkou) převezme ten, kdo je přihlášený; dokud appka uid účtu nezná
  (přihlášení starší verzí, než doběhne obnova tokenu), koncept nechá být.
- **Verze souhlasu je verze textu, který klient ukázal.** Klient posílá a ukládá vlastní
  `RECEIPT_CONSENT_VERSION` svázanou s textem v aplikaci, ne číslo ze serveru. Když server
  chce jinou verzi, klient souhlas neukáže a vyzve k aktualizaci (web k obnovení stránky) —
  stará appka by jinak odeslala souhlas s textem, který uživatel neviděl.
- **Upozornění o zpracování** chodí jen jako lokální notifikace z telefonu (WorkManager se
  periodicky ptá serveru), žádný push přes Google ani e-mail — obsah nákupu nejde třetí straně
  ani do schránky.

### Elektronická účtenka — čte ji zařízení, ne server

Účtenka z e-shopu je PDF s textem, takže ji nemusí číst OCR provozovatele. Soubor proto
**nikdy neopustí zařízení**: web ho přečte v prohlížeči (`features/receipts/electronic/`), ukáže
kontrolu a mutací `submitElectronicReceipt` pošle jen to, co uživatel nechá zaškrtnuté.

- **Odejde:** název a IČO prodejce, země, měna, datum nákupu, celková částka, poplatky mimo
  zboží (doprava, zaokrouhlení) a vybrané položky. Bez některé položky se celková částka ani
  poplatky neposílají — rozdíl by prozradil cenu toho, co uživatel vynechal.
- **Neodejde:** soubor, jeho název, syrový text, odběratel a adresa, číslo dokladu a objednávky,
  spropitné. Vstup API pro ně nemá pole a parser je nevrací (hlídá to `rohlik-parser.spec.ts`).
- **Klíč idempotence je otisk celého souboru**, ne čísla dokladu — číslo by šlo z otisku uhodnout.
- **Doklad, který klient nepřečte, se neodešle.** Nabídnout místo toho odeslání souboru by slib
  „zůstane v zařízení" tiše obešlo.
- **Souhlas se zpracováním obrázků se nežádá** (`consent_version` je `NULL`) — žádný obrázek ani
  zpracování provozovatelem tu není.
- Knihovna pdf.js i její worker se servírují z vlastního webu, ne z CDN.

Uložená účtenka je dál soukromý přehled se stejnými pravidly jako nafocená.

## Identita bez osobních údajů

`auth.app_user` samo nemá pole pro jméno, adresu ani telefon — je to vždy "identita bez
osobních údajů" a smazání účtu (nebo jen profilu) je jeden `DELETE`. Osobní údaje, POKUD si
je uživatel dobrovolně vyplní, žijí ve vedlejší tabulce, viz „Profil uživatele a viditelnost"
níže — tohle je vědomá změna dřívějšího tvrzení, že appka pro ně nemá v API místo vůbec.

- `public_uid` (UUID) — používá se v API i jako JWT `sub`, nikdy databázové `id`, aby nešlo
  počítat ani hádat uživatele podle sekvenčního čísla.
- `email_hash` — `HMAC-SHA256(pepper, normalizovaný e-mail)`. Pepper je jen v proměnné
  prostředí, mimo databázi. Slouží výhradně k VYHLEDÁNÍ účtu při přihlášení; e-mail se
  z něj zpět nedá získat.
- `email_enc` — `AES-256-GCM(e-mail)`, klíč taky mimo databázi. Nutné, protože appka musí
  umět e-mail skutečně přečíst (odeslat OTP kód, pozdější notifikace).
- `public_handle` — generovaná výchozí veřejná identita ("Modrý čáp #4271"), aby si lidé
  ze setrvačnosti nedávali skutečné jméno. Volitelně přepsatelné na vlastní přezdívku
  (`display_name`), nikdy ne na reálné jméno.

Únik databázového dumpu bez pepperu a šifrovacího klíče z env tedy neodhalí jediný e-mail
ani žádnou jinou textovou PII v profilu (viz níže) — obojí sdílí stejný AES-256-GCM klíč
(`security/EmailCipher`).

**IČO provozovny (`core.store.ico`) není osobní údaj uživatele appky** — je to identifikátor
z veřejného rejstříku ekonomických subjektů (ARES), fakt o provozovateli obchodu, ne o
člověku, který obchod v appce založil (ten zůstává jen v `store.created_by_user_id`, stejná
pseudonymizační logika jako jinde v `core.*`). Volitelné potvrzení přes `companyByIco` čte
jen z veřejného ARES, nic z appky do ARES neposílá.

**Moderátor vidí autora, nikdy nahlašovatele — dvě různé věci se schválně jiným pravidlem**
(`docs/reputace.md`, „Moderace"):

- **Kdo záznam NAHLÁSIL** (`core.record_flag.user_id`) z API nejde ven ani moderátorovi —
  slouží výhradně k vynucení „jeden hlas na člověka a záznam" (`uq_record_flag_user`), stejně
  jako `product_review.user_id` výš. Nahlášení je vždy o FAKTU, ne o autorovi ani
  o nahlašovateli.
- **Kdo záznam ZALOŽIL/nahrál** (`created_by_user_id`/`uploaded_by_user_id`) moderátor VIDÍ
  jako `authorPublicUid`/`authorHandle` (`FlaggedRecordItem`, `ModerationObservationItem`) —
  bez toho by nešlo uplatnit „Ukončení a vyloučení" z `docs/podminky-uziti.md` (pozastavit účet
  za opakované porušování). Je to `public_uid`/vykreslený `public_handle`, stejná identita jako
  jinde v API, jen tady navíc gatovaná rolí — na veřejných typech (`Product`, `Store`, `Photo`)
  se autor nikde neobjevuje, jen v moderátorském pohledu. **Jediná výjimka je `ProductReview`**
  (viz „Podepsaná recenze" níž) — tam je autor vidět záměrně, každému čtenáři, ne jen
  moderátorovi.

## Profil uživatele a viditelnost

Přihlášený uživatel si smí volitelně vyplnit jméno, příjmení, telefon, kontaktní e-mail
a avatar (`auth.user_profile`, `UserProfileService`, GraphQL `Viewer.profile`/`updateProfile`)
— to vše je vědomá výjimka z předchozí sekce, ne její popření: údaje jsou **nepovinné**,
leží ve **vlastní tabulce** mimo `app_user` a výchozí viditelnost je **`ANONYMOUS`** (vidí je
jen vlastník), takže appka se dál nechová jako appka, co si říká o jméno.

- **Textová PII je šifrovaná stejným AES-256-GCM jako `email_enc`**
  (`EmailCipher.encryptValue`/`decryptValue`) — BEZ normalizace na malá písmena (na rozdíl
  od e-mailu), protože "Jan Novák" a "jan novák" nejsou zaměnitelné jako přihlašovací adresa.
- **Avatar (`core.media`, `RecordType.USER`) šifrovaný NENÍ** — je to binární soubor mimo
  databázi jako ostatní fotky (`ImageProcessingService` z něj i tak strhne EXIF včetně GPS),
  jen s vlastním REST endpointem `POST /api/media/user/avatar` (recordId se bere z
  `Authentication`, nikdy z URL — v API nikdy DB id) a vždy nejvýš jedním záznamem na
  uživatele (nahrazení staré fotky, ne přidání do fronty). Web i mobil to uživateli
  explicitně ukazují (ikona/tooltip u avatara), ať neplatí mlčky jiná záruka než u
  textových polí vedle.
- **`pg_dump --schema=core --schema=agg` musí avatary typu `USER` vynechat** stejně jako
  `user_id` jinde v `core.*` — nejsou to fotky zboží/obchodu s veřejným zájmem na přežití.
- **Viditelnost je dvouúrovňová**: globální `visibility` (`ANONYMOUS`/`PUBLIC`/`FRIENDS`) je
  jediný gate — `ANONYMOUS` blokuje úplně vše, i kdyby matice níž tvrdila jinak. Jinak
  rozhoduje `auth.user_profile_field_visibility` (existence řádku `(user_id, field,
  audience)` = pole je pro to publikum vidět) nezávisle na tom, jestli je celkový režim
  `PUBLIC`, nebo `FRIENDS` — `UserProfileService.isFieldVisible` je jediné místo pravdy.
  Vlastník vidí přes `me`/`Viewer.profile` vždy úplně vše, filtr se na něj neaplikuje.
- **Skupiny důvěry (přátelé) zatím neexistují** (`docs/datovy-model.md`), takže řádky
  s `audience = FRIENDS` se zatím nikdy neuplatní — to je očekávané, ne chyba. Odkazy na
  "seznam přátel", "hodnocení přáteli" apod. v UI jsou zatím jen `Připravujeme` placeholdery
  bez vlastní logiky.
- **Přihlašovací e-mail se v profilu NEMĚNÍ** — `updateProfile` na něj vůbec nesahá. Změna
  jde přes samostatný REST tok `POST /api/auth/email/change/request` + `/confirm`
  (`EmailChangeService`), který znovu použije OTP mechanismus `LoginChallenge`
  (`ChallengePurpose.EMAIL_CHANGE`), ale kód pošle vždy na **novou** adresu — přímé pole ve
  formuláři profilu by šlo překlepem zamknout účet. Odpověď na `request` je STEJNÁ bez
  ohledu na to, jestli je nová adresa volná nebo už patří jinému účtu (stejná pojistka proti
  enumeraci účtů jako u loginu) — liší se jen OBSAH e-mailu, který vidí jen majitel schránky.
  Skutečná pojistka proti převzetí cizí adresy je až v `confirmChange` (kontrola vlastnictví
  natvrdo, ne spoléhání na nerozlišitelnost response). Úspěšné potvrzení inkrementuje
  `token_version` — odhlásí ostatní zařízení, stejný mechanismus jako "podezření na krádež"
  o pár odstavců výš.
- **Smazání účtu smaže i profil** — `auth.user_profile`/`user_profile_field_visibility` mají
  `ON DELETE CASCADE` na `user_id`, žádná ruční čistící úloha (až GDPR výmaz z účtu vznikne,
  viz „GDPR" níže). Avatar (soubor v `MediaStorage`) se maže při nahrazení novým i při
  explicitním `deleteAvatar`, ne až při smazání účtu — sirotčí soubory po smazaném účtu jsou
  známý zbytkový dluh, stejný jako u ostatních fotek v `core.media`.

## Zpětná vazba

Soukromá vlákna uživatel ↔ správce (`docs/datovy-model.md`, „Zpětná vazba"). Zadání: uživatel
je přihlášený, ale zpětná vazba má být co nejvíc anonymní a sbírat jen nutné minimum.

- **Jen přihlášení.** Anonymní formulář by potřeboval kontakt, IP limit a obranu proti botům;
  přihlášený prošel OTP a má vlastní limit. IP adresa se u zpětné vazby **neukládá ani
  nepočítá v paměti**, User-Agent se nečte, identifikátor zařízení se neposílá.
- **Správce vidí autora jen pseudonymem** („Uživatel #a3f9c2", `FeedbackPseudonymizer`):
  HMAC-SHA256 z `user_id` s klíčem odvozeným z `JWT_SECRET`. Je stabilní, ale záměrně **není**
  veřejný handle ani `publicUid` — vlákno tak nejde spojit s recenzemi a cenami téhož člověka.
  E-mail ani handle z administrace nikdy neodcházejí. Rotace `JWT_SECRET` pseudonymy změní
  (jen štítek, vazby v DB vedou přes `user_id`).
- **Technické údaje jen se souhlasem.** Zaškrtávátko „Přiložit technické údaje" je výchozí
  zapnuté, ale uživatel vidí přesně, co se pošle (verze appky, platforma, OS, jazyk appky);
  po odškrtnutí se nepošle nic. Server ukládá jen tyhle čtyři klíče, oříznuté.
- **Záznam o pádu (jen Android, `crash/CrashReporter.kt`) se přiloží JEN po výslovném
  zaškrtnutí** (výchozí nezaškrtnuto) jako součást textu první zprávy. Zachytávání pádu je
  bez třetí strany (Sentry/Crashlytics by porušily slib „žádná analytika ani sledovací nástroje
  třetích stran" níž), soubor zůstává jen v `filesDir` appky.
- **Smazání.** Uživatel smaže vlastní vlákno skutečně (`DELETE`, zprávy přes CASCADE), i když
  je zablokovaný. Smazání účtu smaže vlákna i blokaci. Uzavřená vlákna se smažou automaticky
  po 365 dnech (`app.feedback.retention-closed`). Otevřené vlákno retence nemaže — konverzace
  ještě běží.
- **Hodnocení 👍/👎** z nenápadné výzvy se ukládá bez vazby na uživatele; stav výzvy
  (kolikrát odmítnuta, kdy znovu) drží jen klient lokálně.
- **Upozornění správci** (`FeedbackDigestNotifier`) nese jen počty — žádný předmět, text ani
  pseudonym, protože e-mail leží mimo appku a retence se na něj nevztahuje. Co v souhrnu už
  bylo, drží `core.feedback_message.digested_at`; výpadek SMTP souhrn jen odloží.
- **Text se zobrazuje jako prostý text** (web interpolace, mobil `Text`), nikdy jako HTML.
- **Mimo čistý export.** Tabulky `core.feedback*` leží ve schématu `core`, ale do čistého
  exportu (`pg_dump --schema=core …`, `docs/datovy-model.md`) nepatří —
  `--exclude-table-data='core.feedback*'`, stejně jako u účtenek. Do GDPR exportu autora naopak
  patří (`GET /api/me/export`).

### Text do zásad v ostatních jazycích

Zásady ochrany osobních údajů jsou právní text jen v češtině (`docs/lokalizace.md`), znění
odstavce o zpětné vazbě je v `docs/zasady-ochrany-osobnich-udaju.md` (bod 3.8). Překlady pro
budoucí překlad zásad:

- **sk** — Spätná väzba aplikácii: Spätnú väzbu môžeš poslať len prihlásený/á. Uložíme typ
  správy, predmet, text tvojich správ a odpovede správcu a — len ak to necháš zaškrtnuté —
  technické údaje (verzia aplikácie, platforma, verzia systému, jazyk aplikácie). IP adresu ani
  identifikátor zariadenia k spätnej väzbe neukladáme. Správca ťa vidí len pod pseudonymom,
  nie pod e-mailom ani menom. Slúži to výhradne na zlepšovanie aplikácie a odpoveď tebe
  (oprávnený záujem). Vlákno môžeš kedykoľvek natrvalo zmazať; uzavreté vlákna mažeme
  automaticky po 12 mesiacoch, všetky vlákna sa zmažú aj so zrušením účtu. Anonymné
  hodnotenie 👍/👎 sa ukladá bez väzby na teba.
- **en** — Feedback: Only signed-in users can send feedback. We store the message type, subject,
  the text of your messages and the administrator's replies and — only if you leave it ticked —
  technical details (app version, platform, system version, app language). We do not store your
  IP address or any device identifier with feedback. The administrator sees you only under a
  pseudonym, never your email or name. It is used solely to improve the app and to reply to you
  (legitimate interest). You can permanently delete a thread at any time; closed threads are
  deleted automatically after 12 months, and all threads are deleted when you delete your
  account. The anonymous 👍/👎 rating is stored without any link to you.
- **pl** — Opinie o aplikacji: Opinię może wysłać tylko zalogowany użytkownik. Zapisujemy rodzaj
  wiadomości, temat, treść twoich wiadomości i odpowiedzi administratora oraz — tylko jeśli
  zostawisz zaznaczone — dane techniczne (wersja aplikacji, platforma, wersja systemu, język
  aplikacji). Nie zapisujemy przy opiniach adresu IP ani identyfikatora urządzenia.
  Administrator widzi cię tylko pod pseudonimem, nigdy pod adresem e-mail ani imieniem. Służy
  to wyłącznie ulepszaniu aplikacji i odpowiedzi tobie (prawnie uzasadniony interes). Wątek
  możesz w każdej chwili trwale usunąć; zamknięte wątki usuwamy automatycznie po 12 miesiącach,
  wszystkie wątki znikają też po usunięciu konta. Anonimowa ocena 👍/👎 jest zapisywana bez
  powiązania z tobą.
- **de** — Feedback zur App: Feedback können nur angemeldete Nutzer senden. Wir speichern die
  Art der Nachricht, den Betreff, den Text deiner Nachrichten und die Antworten des
  Administrators sowie — nur wenn du es angehakt lässt — technische Angaben (App-Version,
  Plattform, Systemversion, App-Sprache). IP-Adresse oder Gerätekennungen speichern wir beim
  Feedback nicht. Der Administrator sieht dich nur unter einem Pseudonym, nie mit E-Mail oder
  Namen. Das dient ausschließlich der Verbesserung der App und der Antwort an dich
  (berechtigtes Interesse). Du kannst einen Verlauf jederzeit endgültig löschen; geschlossene
  Verläufe löschen wir automatisch nach 12 Monaten, alle Verläufe werden auch mit deinem Konto
  gelöscht. Die anonyme 👍/👎-Bewertung wird ohne Bezug zu dir gespeichert.

## Passwordless auth (e-mail → OTP kód → token)

Implementace: `security/OtpService.java`, `security/RefreshTokenService.java`,
`security/JwtService.java`, `controller/AuthController.java`.

**Request krok** (`POST /api/auth/otp/request`) vrací vždy stejnou odpověď
(`{challengeUid, expiresInSec, resendAfterSec}`) bez ohledu na to, jestli e-mail patří
existujícímu účtu — účet vzniká JIT až při úspěšném ověření kódu (`OtpService.verifyOtp`).
Nejde tedy postupně zjišťovat, kdo je zaregistrovaný.

Dvě věci dělají 6místný kód bezpečným navzdory malému prostoru (10⁶ možností):

- **Na e-mail existuje vždy nejvýš jedna aktivní výzva** — nová žádost zneplatní
  předchozí (`LoginChallengeRepository.invalidateActiveChallenges`). Bez toho by šlo
  nafarmit stovky výzev × 5 pokusů a šance uhodnout kód by rostla lineárně s farmováním.
- **`challengeUid` je povinný i při ověření** — váže kód na konkrétní relaci, takže
  znalost cizího e-mailu sama o sobě k přihlášení nestačí.

Kód se hashuje Argon2id (`SecurityConfig.codeEncoder`), inkrement pokusů je atomický
(`LoginChallengeRepository.incrementAttempts`, `UPDATE ... WHERE attempts < max_attempts`),
takže souběžné požadavky nemůžou dohromady vyzkoušet víc než `max_attempts` (výchozí 5)
kombinací. Rate limity (`OtpRateLimiter`, Caffeine): 1/60 s, 5/hod, 10/den na e-mail;
20/hod na IP.

**Rotace refresh tokenů** (`RefreshTokenService.rotate`): každé použití vydá nový token
ve stejné "rodině" (`family_uid`), starému nastaví `used_at`. Token s `used_at` už
nastaveným, použitý MIMO grace window (30 s), znamená pravděpodobnou krádež — revokuje se
CELÁ rodina, ne jen ten jeden token. Uvnitř grace window (typicky ztracená odpověď na
mobilní síti) se opakování toleruje, aby appka neodhlašovala lidi při výpadku signálu.

| | Web | Android |
|---|---|---|
| Refresh token | `httpOnly; Secure; SameSite=Strict` cookie, jen `/api/auth` | tělo odpovědi → `EncryptedSharedPreferences` |
| Access token | v paměti (signál), nikdy `localStorage` | v paměti procesu |
| TTL refresh | 30 dní | 180 dní |

Access JWT (`JwtService`, HS256, 10 min): `sub = public_uid`, claim `tv = token_version`.
Krátká životnost → žádný revokační seznam; okamžité globální odhlášení (změna hesla se
nekoná, ale např. podezření na krádež) se řeší inkrementem `token_version`, který se do
`JwtAuthenticationFilter` promítne nejpozději za 60 s (Caffeine cache).

**Klient obnovuje access token PREVENTIVNĚ podle expirace, ne až po chybě.** Server posílá
životnost v `TokenResponse.expiresInSec` (aby klient nemusel rozebírat JWT) a web i mobil
si token obnoví, jakmile mu zbývá míň než 30 s — `AuthService.validAccessToken` /
`AuthRepository.validAccessToken` jsou jediné místo, odkud se token pro request bere.
Čekat na chybu totiž NEJDE: prošlý token `JwtAuthenticationFilter` mlčky zahodí a request
doběhne jako anonymní (HTTP 200, žádné `errors`), takže dotaz s anonymní variantou —
typicky `me`, které vrátí prostě `null` — vypadá jako normální odpověď. Appka pak tvrdila
„Přihlášen“ a přitom byla serveru cizí, dokud na to náhodou nenarazil dotaz vyžadující
přihlášení. `me` má proto navíc vlastní pojistku (obnova + druhý pokus, pak zánik session)
a obnova běží vždy jen jednou naráz (single-flight) — refresh token rotuje a jeho souběžné
použití mimo grace okno by revokovalo celou rodinu. HTTP 401 z obnovy session ruší, výpadek
sítě ji nechává být.

## GDPR

Export a výmaz (`AccountService`, `AccountController`) jsou hotové — REST tok jako
`EmailChangeService` výš, ne GraphQL mutace.

- **Export**: `GET /api/me/export` — čitelný výpis vlastní identity (handle, e-mail, datum
  založení), volitelného profilu, cenových záznamů stále navázaných na účet (stejné okno jako
  appka sama ukazuje, tzn. posledních 180 dní — starší jsou pseudonymizované, tudíž v exportu
  nejsou), hodnocení kvality, vlastních úprav zboží/obchodu, účtenek (hlavička a řádky,
  bez obrázků — ty si vlastník prohlédne přímo v appce, dokud nevyprší retence) a vláken
  zpětné vazby (zprávy, které autor vidí v appce — bez interních poznámek správce a bez zpráv
  skrytých moderací). Vyžaduje jen platný access token,
  žádné zvláštní potvrzení (na rozdíl od výmazu níž) — čtení vlastních dat nic nevratného
  neriskuje. `user_flag` skórovací systém z původního plánu neexistuje (implementovaná je jen
  složka `L`, viz `docs/reputace.md`) — export ho tedy neobsahuje, není co exportovat.
- **Výmaz**: dvoukrokový OTP tok jako změna e-mailu (`POST /api/me/delete/request` +
  `/confirm`), kód jde vždy na už vlastněnou přihlašovací adresu. Uživatel si NEVYBÍRÁ, co se
  stane s jeho cenovými zápisy — appka je vždy jen anonymizuje, nikdy skutečně nemaže: jde
  o sdílená komunitní data (cena/produkt/obchod), ne o jeho osobní údaj, appka proto nedává
  jednotlivci možnost jednostranně o nich rozhodnout. `fk_price_observation_submitter` je
  `ON DELETE SET NULL`, takže smazání řádku `auth.app_user` observace samo anonymizuje, stejným
  mechanismem jako denní pseudonymizace po 180 dnech — appka pro to nemusí dělat nic navíc.
  Váhu při agregaci to nemění: `PriceAggregationService.weightFor` čte samostatný
  snapshotovaný sloupec `submitter_kind` (`REGISTERED`/`ANONYMOUS`, nastavený při zápisu ceny,
  viz `docs/reputace.md`), ne `submitter_id` — observace registrovaného uživatele tak zůstává
  vážená jako registrovaná i po smazání jeho účtu, ne jako anonymní.

  Appka nejdřív smaže SOUBORY fotek z disku (`MediaStorage`, včetně avataru a obrázků
  účtenek), teprve pak řádek
  `app_user` — ten kaskádou smaže zbytek (`user_profile`, `product_review` — hvězdičky i text,
  `product_user_edit`/`store_user_edit`, `record_flag`, `media` řádky v DB, `refresh_token`,
  `receipt` s obrázky a řádky).
  Katalogová data (zboží, obchod), na která uživatel jen přispěl cenou, samozřejmě zůstávají —
  mažou/anonymizují se jen věci navázané na *jeho* účet.
- Žádná analytika třetích stran, žádné externí fonty ani CDN. Jediná cookie je `httpOnly`
  refresh token → není potřeba cookie lišta.
- Plánovaná AI (`docs/ai.md`) běží lokálně u provozovatele, ne přes cloudové API — jinak by tahle
  věta neplatila.

Výmaz účtu appka v UI nabízí na obou klientech (web `features/profile`, mobil
`ui/profile/ProfileScreen.kt` — dvoukrokový OTP dialog stejným tokem jako web).
**Neimplementováno** zůstává export: `GET /api/me/export` nenabízí v UI žádný klient — jen na
kontaktní e-mail, ručně (viz `docs/zasady-ochrany-osobnich-udaju.md`, „Tvá práva").

## Otevřená rizika / co hlídat

- **OpenStreetMap i Open Food Facts jsou ODbL** (share-alike) — viz `docs/datovy-model.md`,
  oddělení schémat `off`/`osm` od `core`. Na OSM se snadno zapomíná, protože souřadnice
  nevypadají jako "databáze".
- **Mapové dlaždice jdou přímo z klienta na poskytovatele** (výchozí OSM), ne přes server jako
  zbytek geokódování — vědomá, zapsaná výjimka (viz „Mapové dlaždice" výš), ne přehlédnutí.
  Hlídat při případné budoucí revizi, jestli pořád stojí za to (proxy dlaždic je oficiální
  politikou nedoporučená, ne zakázaná — vyžadovala by ale vlastní cache vrstvu navíc).
- Kapacita moderace jednoho člověka je reálný limit — proto co nejvíc automatiky
  (rate limity, detekce anomálií) a co nejméně věcí vyžadujících lidský zásah. Fotky
  (`app.moderation.photo-flags-to-hide`) mají mnohem nižší práh nahlášení než katalog
  (`docs/reputace.md`) přesně z tohohle důvodu.
