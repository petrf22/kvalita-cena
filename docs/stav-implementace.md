# Stav implementace

Podrobný inventář hotových a nehotových funkcí napříč backendem, frontendem a mobilem — jeden
zdroj pravdy pro „co už appka umí a v jakém souboru to žije", odkazovaný z [`CLAUDE.md`](../CLAUDE.md).
Přehledová matice níž je jen rozcestník — podrobnosti (proč tak, jaké soubory, jaké pasti) jsou
v příslušné sekci pod ní.

## Přehled

| Oblast | Backend | Web | Mobil | Stav |
|---|---|---|---|---|
| [Auth, hledání, agregace](#passwordless-auth-a-graphql-základ) | hotovo | hotovo | hotovo | HOTOVO |
| [Zakládání katalogu bez skenování/GPS](#zakládání-katalogu-bez-skenovánígps) | hotovo | hotovo | hotovo | HOTOVO |
| [Uživatelská vrstva nad globálními daty](#uživatelská-vrstva-nad-globálními-daty) | hotovo | hotovo | hotovo | HOTOVO |
| [Výpis „Moje příspěvky"](#výpis-moje-příspěvky) | hotovo | hotovo | hotovo | HOTOVO |
| [Textové recenze](#textové-recenze) | hotovo | hotovo | hotovo | HOTOVO |
| [Moderace](#moderace) | hotovo | hotovo | — (záměr) | HOTOVO |
| [Fotky zboží a provozoven](#fotky-zboží-a-provozoven) | hotovo | hotovo | hotovo | HOTOVO |
| [Profil uživatele a viditelnost](#profil-uživatele-a-viditelnost) | hotovo | hotovo | hotovo | HOTOVO (skupiny důvěry mimo MVP) |
| [Adresa/mapa provozovny](#adresamapa-provozovny) | hotovo | hotovo | hotovo | HOTOVO |
| [Výběr obchodu při zápisu ceny](#výběr-obchodu-při-zápisu-ceny) | hotovo | starší varianta | hotovo | ČÁSTEČNĚ (web zaostává) |
| [Hledání podle čárového kódu](#hledání-podle-čárového-kódu) | hotovo | hotovo | hotovo | HOTOVO |
| [Hledání podle kategorie](#hledání-podle-kategorie) | hotovo | hotovo | hotovo | HOTOVO |
| [Lokalizace a multi-měna](#lokalizace-csskenplde-multi-měna-strojově-čitelný-kontrakt-chyb) | hotovo | hotovo | chybí klientský překlad chyb podle `code` | ČÁSTEČNĚ |
| [Vizuální identita](#vizuální-identita) | — | hotovo | hotovo | HOTOVO |
| [Stránka „O aplikaci"](#stránka-o-aplikaci) | — | hotovo | hotovo | HOTOVO |
| [Zpětná vazba](#zpětná-vazba) | hotovo | hotovo | hotovo (bez administrace) | HOTOVO |
| [Open Food Facts — základní integrace](#open-food-facts) | hotovo | hotovo | hotovo | HOTOVO |
| [Aditiva (E-čka) z OFF](#aditiva-e-čka-z-off) | hotovo | hotovo (beze změny) | hotovo (beze změny) | HOTOVO |
| [Vícejazyčný název a fotky zboží](#vícejazyčný-název-a-fotky-zboží) | hotovo | hotovo | hotovo | HOTOVO |
| [Účtenky](#účtenky) | hotovo | hotovo | hotovo | HOTOVO (worker na PC provozovatele) |
| [Upozornění ke zboží](#upozornění-ke-zboží) | hotovo + agent | hotovo (moderace + zobrazení) | hotovo (zobrazení) | HOTOVO |
| Neimplementováno | — | — | — | viz [„Neimplementováno"](#neimplementováno) níž |

## Passwordless auth a GraphQL základ

Hotovo a ověřeno end-to-end (backend přes curl, web i mobil živě v prohlížeči/emulátoru):
passwordless auth (OTP + refresh rotace; klient si access token obnovuje preventivně podle
`TokenResponse.expiresInSec`, viz `docs/soukromi.md` — čekat na chybu nejde, prošlý token server
tiše odbaví jako anonyma), GraphQL `searchProducts` (filtr obchod/město/kategorie,
hledání i v číselníku kategorií, řazení, stránkování, agregáty v `ProductSearchItem`) /
`searchFacets` / `product` / `productByCode` /
`nearbyStores` / `priceHistory` / `me` / `submitObservations` / `rateProduct`, vážený medián
i denní agregace v `PriceAggregationService` (`agg.price_current` + `agg.price_daily`),
hodnocení kvality jako hvězdičky 1–5 (`core.product_review`, `ProductReviewService` — povinné,
volitelný text recenze viz „Textové recenze" níž).

## Zakládání katalogu bez skenování/GPS

`docs/datovy-model.md`, „Identita provozovny":
`searchStores`/`createStore` (`StoreService` — vyžaduje přihlášení, `uq_store_identity` jako
pojistka proti duplicitám, volitelné IČO s kontrolním součtem + `companyByIco` přes ARES,
volitelné souřadnice přes `geocodeAddress`/OpenStreetMap Nominatim vždy ze serveru) a
`productSuggestions`/`categories`/`createProduct` (`ProductCatalogService` — zboží s EANem
i bez něj; bezkódová druhová položka vyžaduje obchod, sdílí se jen v jeho řetězci, případně
jediné nezávislé provozovně, a vzniká jako `DRAFT`/`isGeneric`, po potvrzení
`app.catalog.draft-confirmations` různými **registrovanými** přispěvateli se překlopí na
`ACTIVE`, confidence agregátu má zastropovaná na `MEDIUM` — `docs/reputace.md`, „Zboží bez
čárového kódu"). `productSuggestions(name, storeId)` hledá v tomto rozsahu i v potvrzených
aliasech s tolerancí překlepů — skóre je maximum ze `similarity` a `word_similarity`, takže
stačí jedno slovo z názvu; **bez `name`** vrátí celou lokální nabídku provozovny seřazenou
podle toho, jak často se v ní zapisuje cena (procházení bez psaní). Nepotvrzené položky jsou
vidět, ale řadí se až za potvrzené a klient je označí. Alias se učí jen z úspěšného cenového
zápisu registrovaného uživatele a zveřejní se po `app.catalog.alias-confirmations` různých
potvrzeních (výchozí 2). Zakládání bezkódové položky má dva stropy navíc:
`app.catalog.max-products-per-store-per-day` a `app.catalog.max-unconfirmed-drafts`
(otevřené DRAFTy jednoho účtu → `PRODUCT_TOO_MANY_UNCONFIRMED`).

### Web

Angular: menu Hledání/Zadat cenu/Nastavení/Účet (na mobilním prohlížeči spodní lišta; „Účet"
přihlášenému rozbalí nabídku voleb účtu, samostatnou stránku účtu má jen mobil), stránka
hledání s filtry a tabulkou, detail produktu s SVG grafem vývoje ceny (`price-chart-geometry.ts`,
testováno Vitestem) a formulářem zápisu ceny přes sdílenou `shared/price-entry-form.ts`
(pohlcuje i `shared/store-picker.ts` — nahrazuje dřívější dvě skoro identické kopie formuláře
na stránce „Zadat cenu" a v detailu produktu), samostatná stránka „Zadat cenu"
(`features/price-entry`) hledá zboží podle názvu i kódu a umí založit nové zboží/obchod
(`features/product-form`, `shared/store-form.ts`) včetně zpětného data (`observedAt`), stránka
nastavení. U bezkódového zboží vybírá nejprve obchod, poslední použitý si lokálně pamatuje 30
dní a původní hledaný text předá cenovému zápisu jako kandidátní alias; nabídku obchodu ukáže
hned po jeho výběru a našeptává průběžně (debounce 300 ms), po zápisu ceny nabídne „zapsat další
zboží v tomhle obchodě". Zápis ceny umí víc cen
z jedné cenovky najednou (`shared/price-rows.ts` — běžná +
klubová + množstevní/MULTIBUY se zadají jedním „+" formulářem a odešlou jedním voláním
`submitObservations`, kolize jediného druhu ceny shodí celou dávku). PROMO navíc umí nepovinnou
platnost „od–do" (`promo_valid_from`/`promo_valid_to`, `docs/datovy-model.md`) — `od` nesmí být
v budoucnu, vypršelá akce zmizí z aktuálních cen (`ProductGraphQlController`, filtr při čtení),
v grafu historie zůstává.

### Mobil

Android: bottom navigation ze 4 záložek (Sken/Hledat/Nastavení/Účet —
`ui/navigation/AppDestinations.kt`), hledání s filtry obchod/město/řazení přežívajícími
přepnutí záložky (`ui/settings/SearchFilterStore.kt` — appka jinak maže při přepnutí celý
navigační zásobník i s `SearchViewModel`), detail s Canvas grafem (`PriceChartGeometry.kt`,
testováno JUnitem), zápis ceny ze skenu i z detailu přes sdílený `ui/common/StorePicker.kt`
(napovídání podle názvu/města, ne jen GPS) a `ui/price/PriceEntryScreen.kt`/
`PriceEntryViewModel.kt` se stejným seznamem řádků „(druh ceny, částka)" jako web
(`ui/price/PriceRowValidation.kt`, testováno JUnitem), založení obchodu
(`ui/store/StoreFormScreen.kt`) i zboží (`ui/product/ProductFormScreen.kt`), mapa/OFF odkazy.
Ruční bezkódový tok stejně jako web začíná obchodem, nabízí jen produkty použitelné v jeho
rozsahu, poslední obchod drží lokálně 30 dní a s cenou odešle i použitou variantu názvu.
Sekce „Zadat cenu" na `PriceEntryScreen` je schovaná za tlačítkem, dokud uživatel jednou
úspěšně nezapíše cenu (`ui/settings/PriceEntryVisibilityStore.kt`) — appka tak stejně dobře
slouží lidem, co jen hledají ceny poblíž.

## Uživatelská vrstva nad globálními daty

`docs/datovy-model.md`, „Uživatelská vrstva nad globálními daty"; práh důvěry a nahlašování
v `docs/reputace.md`: úprava existujícího zboží/obchodu jde do vedlejších patch tabulek
(`core.product_user_edit`/`core.store_user_edit`, `CatalogEditService.updateProduct`/
`updateStore`), globální řádek se nemění — vidí ji jen autor, dokud neproběhne (zatím
nenapsaný) konsolidační job. Nový záznam se zveřejní podle prahu důvěry autora
(`TrustLevelService`, stáří účtu + `auth.app_user.observation_count`) — pod prahem je vidět
jen autorovi, dokud ho nepotvrdí `app.catalog.draft-confirmations` jiných **registrovaných**
přispěvatelů (leave-one-out, stejně jako bezkódové zboží výš). Nahlášení (`core.record_flag`,
`RecordFlagService`, `flagRecord`) skryje záznam po `app.moderation.flags-to-hide` různých
hlasů — hlasuje se o záznamu, nikdy o autorovi; přezkum viz „Moderace" níž. Čtení s překryvem
(`ProductOverlayService`/`StoreOverlayService`, `ViewerContext`/`ViewerContextResolver`) vrací
vždy DETACHED kopii entity (`toBuilder()`), nikdy nepřepisuje spravovanou entitu uvnitř
transakce — Product/Store mají proto GraphQL pole `verified`/`editedByMe` (Store navíc
`pendingConfirmation`), Product `myPrices` („Tvoje cena" vedle komunitního agregátu, i dřív než
ji zpracuje agregace). Angular i Android odráží čtecí stranu stejným rozsahem (badge
„neověřeno"/„tvoje úprava", „Tvoje cena", tlačítko „Nahlásit", gating zakládání pro anonyma —
web `store-picker`/`price-entry-page`, mobil `ui/common/StorePicker.kt`/
`ui/price/PriceEntryScreen.kt`) — **inline úprava existujícího obchodu v UI je hotová** (web
`features/store-detail`, mobil `ui/store/StoreDetailScreen.kt` + `StoreFormScreen.kt` v režimu
editace, oba volají `updateStore`) — obchod má i nepovinné pole `url` (odkaz na jeho stránku
u řetězce), stejnou cestou přes `core.store_user_edit` jako street/postalCode. **Výběr řetězce
při zakládání/editaci obchodu je od 2026-08-29 hotový** — číselník
`core.retail_chain` (od 2026-12-22 import pro 7 zemí a správa na `/admin/chains`, `docs/retezce.md`),
našeptávač `Query.chains` (`ChainCatalogService`/`RetailChainRepository.searchByText`,
`core.norm_text` jako u `searchStores`) a pole na obou klientech (web `shared/store-form.ts`,
mobil `ui/store/StoreFormViewModel.kt` + `SearchableDropdown.kt`) — výběr předvyplní název
obchodu jen když je pole ještě prázdné, `chainId`/`clearChain` v `CreateStoreInput`/
`UpdateStoreInput` se teď skutečně posílají. **Inline úprava zboží je teď taky hotová** — vstup
jen z detailu zboží (web `features/product-detail` + `app-product-form` v modalu, mobil
`ui/detail/ProductDetailScreen.kt` + `ui/product/ProductFormScreen.kt` v režimu editace), oba
volají `updateProduct`. Čárový kód je v editaci jen ke čtení (`UpdateProductInput` ho neumí
změnit) a fotky/návrhy podobných položek se v editaci skryjí (fotky se spravují v galerii na
detailu). Gramáž/objem se posílá vždy jako dvojice `netContentValue`/`netContentUom`, i když se
změnila jen jednotka gramáže nebo přepínač váhového zboží
(`netContentForUpdateSubmit`/`buildUpdateProductInput` na webu, `ProductFormValidation.kt` na
mobilu) — stejná past jako u `createProductFromOff` (`.claude/rules/formular-zbozi.md`).

**Jednotku gramáže si vybírá uživatel** (od 2026-09): před číselným polem je combobox
`NET_CONTENT_UOM_CHOICES` (g/kg/ml/l) na obou klientech. Motivace je opisování z obalu — „60 g"
je snazší a méně chybové než „0,0165 kg". V databázi se nic nemění:
`core.product.net_content_value`/`net_content_uom` tuhle dvojici uměly od začátku
a `net_content_base` (kg/l/ks) si z ní server dopočítá sám (`NetContentCalculator`), takže
jednotková cena i agregáty počítají dál z jednoho čísla. Zvolená jednotka je zároveň ta
zobrazovaná — detail zboží ukazuje `netContentValue` s jejím popiskem, tedy „60 g", ne „0,06 kg".

**Základní jednotka se z formuláře jako otázka ZMIZELA** (2026-09, druhá vlna): combobox
jednotky ji odvodí (`unitBaseForUom`) a prázdná volba „—" znamená `COUNT`, tedy „cena platí za
balení". Dřívější radio „Kus / Hmotnost / Objem" nutilo odpovědět na nezodpověditelné (rohlík:
kus, nebo hmotnost?) a přitom `COUNT` znamenal přesně totéž co nevyplněná gramáž — kusovou
hodnotu formulář poslat nikdy neuměl, `visibleNetContent` ji u `COUNT` vždy zahodila. Počet
kusů v balení zůstává vlastním volitelným polem (`piecesInPack`), to je jiná informace.
Přepínač váhového zboží se tím osamostatnil: stojí nad blokem gramáže, je vidět vždy a zapnutý
blok celý skryje, protože server u váhového zboží gramáž ignoruje (`net_content_base` = 1) a za
kg/l/kus se cena označuje až při zápisu ceny (`QuantityBasis`).

## Výpis „Moje příspěvky"

Čtecí vrstva nad výše popsanou uživatelskou vrstvou: `myProducts`/`myStores`/`myObservations`/
`myEdits` (`MyContributionsGraphQlController`, `MyContributionsService`, vyžadují přihlášení)
vrací vlastní založené zboží/obchody, vlastní zapsané ceny a vlastní úpravy cizích záznamů,
každý s `PublicationStatus` (`state` PUBLIC/AWAITING_CONFIRMATIONS/HIDDEN_AFTER_FLAGS/
PENDING_MERGE/MERGED + konkrétní `confirmationsReceived`/`confirmationsRequired`, dopočítané dávkově
přes `PriceObservationRepository.countDistinctProductContributorsExcludingBatch`/
`countDistinctContributorsExcludingBatch`, které počítají jen registrované přispěvatele) — cíl
je, aby uživatel viděl „zatím 1 ze 3", ne jen štítek „čeká na potvrzení" bez kontextu.
`MyObservationItem.publication` dědí horší ze stavů blokujícího zboží a obchodu (cena sama
žádný práh nemá). Web má stránku `/my` (`features/my-contributions`, odkaz z Účtu, sdílená
`shared/publication-status.ts` + `publication-status-text.ts` s testem), mobil obrazovku
`ui/contributions/MyContributionsScreen.kt` + `MyContributionsViewModel.kt` (odkaz z
`AccountScreen.kt`, `GraphQlClient.myProducts`/`myStores`/`myObservations`/`myEdits`,
`PublicationStatusText.kt` s JUnit testem) — obojí pět záložek Zboží/Obchody/Ceny/Úpravy/
Recenze (`myReviews`, bez `PublicationStatus` — recenze žádný práh zveřejnění nemá, jen
`hidden` po moderaci, viz „Textové recenze" níž).

## Moderace

`docs/reputace.md`, „Moderace"; T4 v „Odstupňování přístupu": nástroj pro přezkum nahlášených
záznamů, chyběl přesně tam, kde appka i uživatelům slibovala „čeká na přezkum".
`ModerationService`/`ModerationGraphQlController` — role je sloupec
`auth.app_user.is_moderator` (nastavuje se ručně SQL, `docs/nasazeni.md`, promítne se do
`ROLE_MODERATOR` nejpozději do 60 s přes stejnou TTL cache v `JwtAuthenticationFilter`, co
hlídá `token_version`). `flaggedRecords` vypíše frontu nevyřízených nahlášení včetně skrytého
obsahu (predikáty viditelnosti v `Product`/`Store`/`MediaController`/`MediaService` mají navíc
větev `|| viewer.moderator()`); `resolveFlags` je jediná cesta zpět (`DISMISSED` vrátí
`hidden_at` na `NULL`, `UPHELD` skrytí potvrdí i pod prahem). Cenu nejde nahlásit komunitně
(`core.record_flag` míří jen na katalog), moderátor ji zamítá přímo přes
`moderationObservations`/`setObservationRejected` → `ObservationStatus.REJECTED` + povinné
zařazení do `agg.recompute_queue`. `setUserSuspended` pozastaví účet
(`docs/podminky-uziti.md`, „Ukončení a vyloučení") — `AppUserStatus.SUSPENDED` blokuje
autentizaci i nový OTP kód (`OtpService`), refresh tokeny se revokují
(`RefreshTokenService.revokeAllForUser`). Kdo nahlásil zůstává skryté i moderátorovi
(`record_flag.user_id`), kdo záznam založil vidí naopak jen moderátor
(`authorPublicUid`/`authorHandle`) — dvě různé věci se schválně jiným pravidlem
(`docs/soukromi.md`). Jen web (`/moderation`, odkaz z Účtu jen pro moderátora), mobil nemá —
je to nástroj provozovatele, ne appky. Fronta zahrnuje i nahlášené recenze
(`RecordType.REVIEW`) — `FlaggedRecordItem.review` (nový typ `FlaggedReview`) nese `product`
jako kontext textu, autor je autor recenze, ne autor zboží. U nahlášeného bezkódového produktu
lze vybrat kanonický cíl z našeptávače ve stejném rozsahu a zavolat `mergeProducts`: backend
ověří obchodní rozsah a jednotky cen (`ProductMergeUnits`), přesune historii a související obsah, přepočítá agregáty a staré ID
přesměruje na cíl. Samostatná záložka „Duplicity" (`duplicateCandidates`) nabízí dvojice
podobných bezkódových položek v témže rozsahu a kategorii i bez nahlášení — duplicitu totiž
nikdo nenahlásí, jen tiše rozděluje ceny jedné věci do dvou košů; slučuje se vždy ručně a směr
si volí moderátor. `renameGenericProduct` opraví kanonický název pro všechny (na rozdíl od
`updateProduct`, který je osobní patch) a původní název zachová jako `ACTIVE` alias.

## Textové recenze

`docs/datovy-model.md`, „Hodnocení kvality a text recenze"; `docs/soukromi.md`, „Podepsaná
recenze": `core.product_review` (přejmenováno z `product_quality_rating`) nese hvězdičky
povinně a text volitelně (max 1000 znaků) v JEDNOM řádku, ne ve dvou entitách.
`ProductReviewService`/`ProductReviewGraphQlController` — `productReviews` (T1 gating: anonym
dostane `loginRequired: true` a prázdné `items`, ale reálný `totalCount`), `myReviews`
(`MyContributionsService`, i vlastní skryté moderací), `saveProductReviewText`/
`deleteProductReviewText` (text vyžaduje existující hodnocení hvězdičkami,
`REVIEW_REQUIRES_RATING`, vlastní denní rate limit oddělený od `rateProduct`). Autor recenze
je **první veřejné místo v API, kde je vidět na netriviálním typu** — `authorPublicUid`/
`authorName` (vykreslené `PublicNameRenderer`: veřejná přezdívka s dolepeným `#číslo`, jinak
lokalizovaný handle). Nahlašování/moderace přes stejný `flagRecord`/`ModerationService` kanál
jako zboží/obchod/fotka (`RecordType.REVIEW`, práh mezi fotkou a katalogem).

Web: tlačítko Napsat/Upravit recenzi vedle hvězdiček na detailu zboží (viditelné až po
ohodnocení), `nz-modal` se zápisem/úpravou/smazáním a počítadlem znaků, karta s výpisem
recenzí a stránkováním pod hvězdičkami, pátá záložka „Recenze" v `/my`. Mobil: `AlertDialog`
stejným vzorem jako `EmailChangeDialog`, výpis s donačítáním (`loadMore`, stejný vzor jako
hledání), pátá záložka v `MyContributionsScreen.kt`.

## Fotky zboží a provozoven

`docs/datovy-model.md`, „Fotky zboží a provozoven"; práh nahlášení v `docs/reputace.md`:
`core.media` nese metadata, binární obsah (originál i náhled) leží mimo databázi za rozhraním
`MediaStorage`/`LocalFileSystemMediaStorage`, zpracování (`ImageProcessingService`) fotku vždy
překreslí z pixelů do nového JPEGu — strhne tak veškerá metadata včetně EXIF GPS
(`docs/soukromi.md`), otočí podle EXIF `Orientation` a zmenší jen dolů. Upload jde přes REST
(`MediaController`, multipart — GraphQL to nepodporuje), metadata přes GraphQL (`Photo` typ,
`Product.photos`/`Store.photos` přes `@BatchMapping`, `updatePhoto`/`deletePhoto`). Nahlášení
fotky (`RecordType.PHOTO`) má mnohem nižší práh než katalog
(`app.moderation.photo-flags-to-hide = 1`, `docs/reputace.md`). Web (`shared/photo-gallery.ts`)
i Android (`ui/common/PhotoGallery.kt`/`PhotoPicker.kt`, Coil) mají galerii s náhledem, smazáním
vlastní fotky a nahlášením cizí, na detailu zboží i obchodu. Fotka nese i druh
(`photo_kind`: `ITEM`/`LABEL`/`OTHER`, `docs/datovy-model.md`) a formulář nového zboží nabízí
dva nepovinné sloty (fotka zboží, fotka etikety) — appka nahraje soubor až po založení produktu
(`shared/photo-slot.ts` na webu, `ui/common/PhotoSlot.kt` na mobilu).

Mobil má navíc prohlížeč přes celou obrazovku (`ui/common/ZoomableImage.kt` v `PhotoGallery.kt`):
listování prstem, zvětšení dvěma prsty i dvojklikem, posun tažením, ruční implementace bez další
knihovny. Řadí za vlastní fotky i obrázky obalu a etikety z Open Food Facts
(`Product.externalImages`, atribuce u každého snímku i na náhledu v pásu) — dřív se z nich na
detailu zboží zobrazovala jen neklikatelná miniatura u atribuce. Web obojí (zatím) nemá,
`shared/photo-gallery.ts` je pořád modál pevné šířky s prev/next.

## Profil uživatele a viditelnost

`docs/soukromi.md`, „Profil uživatele a viditelnost"; datový tvar v `docs/datovy-model.md` pod
stejným názvem: jméno, příjmení, přezdívka, telefon, kontaktní e-mail (všechno nepovinné,
`auth.user_profile`, šifrované stejným AES-256-GCM jako `email_enc` —
`EmailCipher.encryptValue`/`decryptValue`) a avatar (`core.media`, `RecordType.USER`, šifrovaný
NENÍ, vlastní REST `POST /api/media/user/avatar` — recordId se bere z přihlášení, ne z URL).
Výchozí viditelnost `ANONYMOUS`; u `PUBLIC`/`FRIENDS` rozhoduje matice
`auth.user_profile_field_visibility` po jednotlivých polích a publikách
(`UserProfileService.isFieldVisible`, jediné místo pravdy i pro viditelnost avataru v
`MediaController`) — řádky pro `FRIENDS` se zatím nikdy neuplatní, skupiny důvěry v MVP
neexistují. Přihlašovací e-mail se mění VÝHRADNĚ přes samostatný OTP tok
(`POST /api/auth/email/change/request`+`/confirm`, `EmailChangeService`) na NOVOU adresu, ne
polem v profilu — potvrzení inkrementuje `token_version` (odhlásí ostatní zařízení). GraphQL
`Viewer.profile`/`updateProfile`/`deleteAvatar`. Web (`features/profile`) i Android
(`ui/profile/ProfileScreen.kt`) mají formulář, tabulku viditelnosti a odkaz z Účtu; „Seznam
přátel"/„Hodnocení systémem"/„Důvěra od přátel"/„Moje statistiky" jsou zatím jen neaktivní
odkazy (`docs/reputace.md`).

## Adresa/mapa provozovny

`reverseGeocode` (souřadnice → adresa, `GeocodingService`, vždy ze serveru jako
`geocodeAddress`, souřadnice se před dotazem na Nominatim zaokrouhlí na 4 desetinná místa,
`docs/soukromi.md`) doplňuje adresu po „Použít mou polohu". Mapa nad OpenStreetMap (web
`shared/location-map.ts` + `shared/map-tiles.ts` — Leaflet, lazy `import()`; mobil
`ui/common/LocationMap.kt` + `MapConfig.kt` — osmdroid) umožňuje náhled i výběr bodu
klikem/přetažením značky — dlaždice se na rozdíl od geokódování stahují přímo z klienta,
vědomá výjimka zapsaná v `docs/soukromi.md`, zmírněná tím, že se mapa nenačte, dokud si o to
uživatel výslovně neřekne. Poskytovatel dlaždic je konfigurovatelný (web `map-tiles.ts`, mobil
`KVALITACENA_MAP_TILE_URL`), výchozí OpenStreetMap Mapnik. Mobil navíc má tlačítko „Na mou
polohu" přímo v mapě (jednorázový `getCurrentLocation`, `ui/common/OsmMapView.kt` —
`MyLocationButton`, sdílené `LocationMap`/`StoreMap`), atribuci poskytovatele přímo v mapě
(`CopyrightOverlay`) a mapu se značkami obchodů k výběru (`ui/common/StoreMap.kt`, zapojená do
`StorePicker`) — souřadnice uživatele se do ní na rozdíl od `LocationMap` v editovatelném
režimu vůbec nedostávají, appka jen ukáže obchody, které už zná.

**Souřadnice se od 2026-09 na mobilu dohledají samy z vyplněné adresy**
(`StoreFormViewModel.scheduleGeocode`, debounce 800 ms, jen když obchod žádné souřadnice nemá —
bod z mapy, z „Použít mou polohu" ani z OSM kandidáta se nikdy nepřepíše). Jediný nález se
rovnou použije, víc kandidátů zůstává na výběru, prázdný výsledek je tichý (obchod jde uložit
i bez souřadnic). Dosavadní tlačítko „Najít souřadnice" zůstalo jako ruční zopakování —
dohledání umí tiše selhat, protože Nominatim blokuje datacentrové IP (`docs/spusteni.md`).
Web takhle hledá jen u adresy předvyplněné z účtenky (`StoreForm.autoGeocode`), jinak tlačítkem.

Když OSM dům nezná, otevře se mapa aspoň na obci (`GeocodeResult.areas`, `docs/datovy-model.md`).
Výběr bodu jde na obou klientech zvětšit přes celou obrazovku (bod se předá až potvrzením) nebo
nahradit vložením souřadnic či odkazu z openstreetmap.org (`shared/parse-coordinates.ts`,
`ui/common/ParseCoordinates.kt` — stejné testovací případy).

## Výběr obchodu při zápisu ceny

**Mobil** (`ui/common/StorePicker.kt`, `ui/price/PriceEntryViewModel.kt`): obchody v okolí se
hledají samy po otevření zápisu ceny, nálezy jsou vidět jako seznam se vzdáleností (počítá ji
klient, `ui/common/GeoDistance.kt`), okruh si uživatel volí v Nastavení
(`ui/settings/NearbyRadiusStore.kt`, 200 m – 5 km, výchozí 500 m) a „hledat v širším okolí" ho
posune o krok pro danou obrazovku. Prázdný stav a každý důvod chybějící polohy
(`ui/common/NearbyState.kt`) mají vlastní text s akcí, co udělat. Nabídka provozoven
z OpenStreetMap (`nearbyOsmStores`, backend `OverpassPoiService`) se načte, když vlastní
katalog v okolí nic nemá; vybraný kandidát předvyplní formulář a obchod se uloží
s `data_origin = 'OSM_DERIVED'` (`docs/datovy-model.md`). Čistá logika je v
`ui/price/StorePickerLogic.kt` a `ui/common/GeoDistance.kt`, obojí s JUnit testy.

Zapamatovaný obchod se od 2026-09 ukládá celý (`LastStoreStore` drží snapshot DTO, ne jen id),
takže v obchodě bez signálu je předvybraný bez jediného dotazu na server — dřív se detail vždy
dotahoval přes `storeById` a offline nebyl k dispozici ani on.

**Zápis ceny bez signálu (mobil, 2026-11).** Hlavní scénář appky je zápis u regálu, kde signál
často není. Dřív sken bez sítě skončil hláškou „kód neznáme" a nabídkou založit zboží; teď se
cena uloží do fronty v zařízení a odejde sama po připojení:

- **Fronta** (`price/PendingPriceStore`, `filesDir/prices/pending/<uuid>.json`) drží čárový kód
  nebo id zboží, obchod, ceny a **čas, kdy uživatel cenu viděl** — ten jde serveru jako
  `observedAt`, takže `observed_at` ≠ `created_at` konečně nese skutečný rozdíl
  (`docs/datovy-model.md`). Odesílá `PriceUploadWorker` (WorkManager, jen s připojením, bez GMS).
- **Sken úplně bez signálu**: zboží se nenačte, cena se zapíše jen s kódem
  (`PriceEntryViewModel.productPendingLookup`) a zboží dohledá až worker přes
  `productLookupByCode`. Zboží, které katalog nezná (ani to, které zná jen Open Food Facts), se
  **nikdy nezakládá samo** — položka přejde do stavu „Doplnit zboží" a uživatel ho založí
  běžným formulářem (ODbL, `createProductFromOff`). U zboží na váhu se appka po dohledání
  zeptá, jestli byla cena za kg, litr, nebo kus — naslepo se zapisuje „za balení".
- **Opakované odeslání cenu nezdvojí** — ani anonymní: formulář vygeneruje id odeslání PŘED
  prvním pokusem a stejné id nese i položka fronty, do které cena spadne po výpadku sítě
  (`pendingPriceDraft(submissionId)`). Worker ho posílá jako `clientSubmissionId` a server
  opakování téže dávky pozná a vrátí už zapsané řádky (`PriceObservationService.submit`,
  `docs/datovy-model.md`). Souběžné zápisy téhož odeslání nebo téhož uživatele u jednoho zboží
  a obchodu server řadí za sebe advisory zámkem (`PriceObservationRepository.lockForSubmit`),
  takže se nesrazí až na unikátním indexu, kde by šlo vrátit jen kolizi bez druhu ceny. Stejné
  id od jiného účtu je chyba klienta s vlastním kódem `OBSERVATION_SUBMISSION_ID_CONFLICT`.
  Fronta automaticky opakuje jen výpadek sítě; každou chybu serveru ukáže uživateli, aby se
  nemohla zacyklit.
- **Kolize jednoho druhu ceny neshodí zbytek dávky**: server odmítne celou dávku, když už má od
  uživatele cenu jednoho z druhů z téhož dne (`OBSERVATION_PRICE_KIND_ALREADY_SUBMITTED_TODAY`
  s druhem v `params`). Fronta ten druh vyřadí a zbytek pošle znovu
  (`pricesAfterKindCollision`, `PendingPriceStore.dropPriceKind`); dřív brala odpověď jako
  úspěch celé položky a běžná cena se ztratila, když server měl klubovou.
- **Výběr obchodu bez signálu**: obchody, které zařízení už vidělo (`price/StoreCache`, nejvýš
  200, 90 dní), se nabídnou seřazené podle vzdálenosti — GPS funguje i bez sítě. Zapamatovaný
  obchod se předvybere, jen když je v okruhu (`storeToPreselectOffline`).
- **Obrazovka „Čekající ceny"** (`ui/pending/`) a odznak na skenu a v „Moje příspěvky": co čeká,
  co potřebuje zásah (doplnit zboží, zvolit základ ceny, přihlásit se) a proč server cenu
  odmítl. Cena odejde jen pod účtem, který ji zapsal; po jeho přihlášení se vrátí do fronty sama.

Ověřeno v emulátoru 2026-11-16: zápis s vypnutou sítí, po zapnutí cena do několika sekund
odešla a `observed_at` nese čas zápisu. Ručně zbývá odklikat neznámý kód, zboží na váhu,
odhlášení s čekající cenou a tmavý režim.

**Neimplementováno na webu** — `shared/store-picker.ts` má pořád tlačítko „Najít v okolí",
pevný okruh a žádnou nabídku z OSM. Backend je připravený (dotazy jsou aditivní), chybí jen
frontend.

## Hledání podle čárového kódu

`searchProducts` (backend `ProductSearchService.codeQuery`, `ProductSearchRepositoryImpl` —
jedna ze čtyř větví CTE `candidate`) rozpozná dotaz tvořený jen číslicemi délky 8–14 a zkusí ho
i jako GTIN (`core.product_code`, jen `code_type = GTIN`, nikdy `STORE_INTERNAL`) vedle
fulltextu podle názvu — funguje tak zadarmo na webu i mobilu, obojí volá stejný GraphQL dotaz.
Mobil navíc na `PriceEntryScreen` nabízí tlačítko „Hledat ceny tohoto zboží", které naskenovaný
kód (nebo název u vstupu z detailu) přehodí do záložky Hledat přes
`ui/common/NavigationResults.searchQuery` — výpis „Aktuální ceny po obchodech" pod naskenovaným
zbožím totiž není omezený na město, jen na zemi.

**Stav (2026-12-09):** obě hledání mají tlačítko skenu (web modal s `app-barcode-scanner`,
mobil `ROUTE_SCAN_CODE`). Když EAN nic nenajde, web se zeptá `productLookupByCode` (hledání
respektuje filtry, lookup ne — `EXISTING` pak znamená „mimo filtr") a nabídne „Přidat zboží
s tímto kódem" → `/price?code=…` (`price-entry-page` rovnou hledá podle kódu); mobil otevře
formulář zboží s předvyplněným kódem (`productFormRoute(barcode, writePrice = true)`), který si
OFF i existující zboží zjistí sám. Mobilní formulář zboží po skenu kódu nově hledá v katalogu
a OFF stejně jako web (`ProductFormViewModel.onCodeScanned`), dřív kód jen opsal do pole.

## Hledání podle kategorie

`searchProducts` matchuje dotaz zároveň v názvu zboží a v číselníku kategorií (celý podstrom,
`core.category.path`) — zboží „bio 3,5 % tuku" v kategorii Mléko se najde na „mléko", i když to
slovo v názvu nemá (`ProductSearchRepositoryImpl`, CTE `cat_hit`/`cat_scope`). Argument
`categoryId` navíc filtr zúží explicitně (AND nad textovou shodou, taky bere podstrom);
neplatné id vrací `CATEGORY_NOT_FOUND`. Diakritika je sjednocená přes `core.norm_text` na obou
stranách (`idx_product_name_norm_fts` nahradil starý `idx_product_name_fts`). Klienti pro výběr
kategorie znovupoužívají stejné komponenty jako ve formuláři zboží (web `nz-tree-select` +
`shared/category-tree.ts`, mobil `SearchableDropdown` + `ui/common/CategoryTree.kt`), mobil
navíc filtr přežívá přepnutí záložky (`SearchFilterStore`).

## Lokalizace: cs/sk/en/pl/de, multi-měna, strojově čitelný kontrakt chyb

`docs/lokalizace.md` je jeden zdroj pravdy — jazyky, mapa země→měna→locale, pravidla překladu,
přehled testů: backend má `ErrorCode`/`AppException` (`extensions.code` je závazný kontrakt,
`message` jen lokalizovaný fallback podle `Accept-Language`),
`MessageSource`/`UserAwareLocaleResolver`, měnu jako součást PK `agg.price_current`/
`agg.price_daily` (jinak by vážený medián mísil CZK/EUR/PLN), `core.category_i18n`,
strukturovaný `HandleGenerator` (rod přídavného jména), `CompanyIdValidator`/`CompanyRegistry`
per zemi (IČO CZ/SK, NIP PL). **Kurzovní lístek ČNB a zobrazovací měna**
(`docs/lokalizace.md`, „Kurzovní lístek a zobrazovací měna"): denní stahování do vlastního
schématu `fx.exchange_rate` (`ExchangeRateSyncService`, backfill od nejstarší ceny v DB),
přepočet vždy kurzem platným k datu CENY, nikdy dnešním (`FxRateService`), nic z toho nejde do
`agg.*` — přepočet je čistě čtecí vrstva (`ConvertedPrice`), přenášená hlavičkou
`X-Display-Currency`, ne argumentem dotazu; USD je jen zobrazovací (nejde v ní zapsat cenu).
Frontend má Transloco (runtime přepínání, `FormatService` nad `Intl.*` misto `CurrencyPipe`/
`DatePipe`/`DecimalPipe`, anglické routy s českými redirecty) se všemi stránkami přepsanými na
i18n klíče a přepínačem zobrazovací měny v Nastavení (`DisplayCurrencyService`). Mobil má
`values-{sk,en,pl,de}/` vedle `values/` (čeština, zdroj i fallback), `AppCompatDelegate
.setApplicationLocales()`, `UiText` (`Res`/`Plural`/`Raw`) pro odklad `stringResource` do
Compose kontextu, `Money.kt`/`CompanyId.kt` zrcadlící backendová pravidla, stejný přepínač měny
(`ui/settings/DisplayCurrencyStore`) — všechny tři appky mají testy/lint guardy hlídající shodu
klíčů napříč jazyky (`docs/lokalizace.md`, „Testy a CI guardy"). **Country selector v UI**
(`docs/lokalizace.md`, „Country selector v UI"): `Query.countries` (číselník ze
`app.i18n.country-currency`), `CountryResolver` sjednocující dřívější duplicitní odvození země
ve `StoreGraphQlController`/`ProductGraphQlController`, `CreateStoreInput.country` bez
literálního defaultu (dřív se slovenský/polský obchod založený bez „Použít mou polohu" tiše
uložil jako český a dostal CZK navěky), oprava země existujícího obchodu jako jediná výjimka
zapisující rovnou do `core.store` místo `store_user_edit` (gatováno `TrustLevelService.
isTrusted`, `docs/datovy-model.md`, „Uživatelská vrstva nad globálními daty"), `uq_store_identity`
s `country` v indexu, nezávislý přepínač v Nastavení (`CountryService`/`CountryStore`) a
zobrazení kódu země u obchodu jen když se liší od zvolené domácí země
(`shared/store-label.ts`/`ui/common/StoreLabel.kt`).

**Neimplementováno**: klientský překlad chyb podle `code` na mobilu (appka ukáže
`serverMessage`, protože `network/Dto.kt` negeneruje typy ze schématu jako web); jazyky appky
nad `de` — plán expanze rozšířil na 16 zemí, ale jazyků appka umí zatím jen pět, viz
`docs/lokalizace.md`, „Co zbývá".

## Vizuální identita

Ikona appky (rámeček skeneru s pruhy čárového kódu, `#1677FF`) i favicon/PWA manifest/Android
launcher z ní odvozené — `docs/branding.md` je zdroj pravdy, geometrie sama žije
v `tools/icons/generate.py` (`python3 tools/icons/generate.py` po každé úpravě kresby).

## Stránka „O aplikaci"

Popis appky, odkud appka bere data (dřív karta „Zdroje dat" v Nastavení, přesunuto sem i s
řádkem verze appky), otevřený kód (GNU AGPL-3.0, odkaz na `github.com/petrf22/kvalita-cena`) a
kontakt — web `features/about` (`/about`, odkaz ze `features/settings`), mobil
`ui/about/AboutScreen.kt` (odkaz ze `SettingsScreen.kt`, otevírání externích odkazů přes
`ui/common/ExternalLinks.kt`). Na rozdíl od Podmínek užití/Zásad ochrany osobních údajů se text
plně překládá do všech pěti jazyků (není to právní text).

## Zpětná vazba

`docs/datovy-model.md`, „Zpětná vazba"; `docs/soukromi.md`, „Zpětná vazba". Od 2026-12 soukromá
vlákna mezi přihlášeným uživatelem a správcem (dřív jednosměrný anonymní formulář s
proof-of-work a spam skóre — odstraněno i s `FeedbackChallengeService`, `FeedbackSpamDetector`,
web `shared/proof-of-work.ts` a mobilním `ProofOfWork.kt`).

- **Backend:** `FeedbackThreadService` (uživatel), `FeedbackAdminService` (správce,
  `auth.app_user.is_admin`), `FeedbackGraphQlController`/`FeedbackAdminGraphQlController`,
  `FeedbackPseudonymizer`, `FeedbackRateLimiter` (jen na uživatele), `FeedbackRetentionService`
  (uzavřená vlákna po 365 dnech), `FeedbackDigestNotifier` (souhrnný e-mail správci nejvýš
  1× za hodinu, jen počty). `feedbackSettings` dává klientům limity, odkaz na GitHub Issues
  a prahy nenápadné výzvy. Testy: `FeedbackThreadIntegrationTest` (autorizace, blokace, limity,
  retence, CASCADE), `FeedbackRateLimiterTest`, `FeedbackPseudonymizerTest`,
  `FeedbackDigestNotifierTest`.
- **Web:** `features/feedback` (`/feedback`, seznam vláken, nové vlákno s náhledem technických
  údajů, detail), odznak nepřečtených v patičce a u Nastavení, administrace
  `features/admin-feedback` (`/admin/feedback`, jen `Viewer.admin`), nenápadná výzva
  `services/feedback-prompt-service.ts` na úvodní stránce.
- **Mobil:** `ui/feedback/` (seznam, nové vlákno, detail; odznak v Nastavení a na záložce),
  nenápadná výzva na úvodní obrazovce. Administrace jen na webu. Záznam o pádu
  (`crash/CrashReporter.kt`) jde přiložit k první zprávě, výchozí nezaškrtnuto.

## Open Food Facts

Implementováno: Open Food Facts EAN lookup s cache, odděleným `off.product` snapshotem,
výchozími hodnotami při založení produktu (`createProductFromOff`, `OffProductCatalogService`)
a možností uživatelského přepsání. GraphQL API (`productLookupByCode`, `Product.externalImage`/
`catalogAttribution`) i mobilní/webový `Dto.kt`/`product-service.ts` jsou hotové a otestované;
`price-entry-page`/`PriceEntryScreen` na sken/zadání neznámého EANu volají `productLookupByCode`
a formulář nového zboží (`product-form.ts`/`ProductFormViewModel.kt`) OFF kandidáta předvyplní
(gramáž i s jednotkou, jak ji OFF nese, typicky G/ML) a odešle přes `createProductFromOff` — jen pole, která
uživatel skutečně změnil oproti OFF defaultu, aby nevznikl zbytečný `core.product_user_edit`
patch. Detail zboží na obou klientech zobrazuje `catalogAttribution`/`externalImage` (od 2026-09
vybraný podle jazyka obalu, viz „Vícejazyčný název a fotky zboží" níž). Klientská
session cache nad `productLookupByCode` (`ProductService`/`GraphQlClient`) šetří opakované
dotazy na stejný kód. Zpětné publikování oprav do OFF zůstává mimo MVP.

## Vícejazyčný název a fotky zboží

Zboží nese název ve všech jazycích appky, ne v jednom (`core.product.name` + `name_lang`
pro primární, `core.product_name` pro překlady, `off.product_name` pro varianty z OFF).
Zobrazuje se název v jazyce klienta s fallbackem napříč jazyky, `Product.nameLang` říká,
z jakého jazyka název doopravdy je, a `Product.names` nese všechny — z toho formulář na obou
klientech plní sbalenou sekci „Názvy v jiných jazycích". Doplnění chybějícího jazyka jde
globálně, změna existujícího do osobního patche. Hledání i nabídka duplicit matchují napříč
všemi jazyky.

Fotky mají stejné pravidlo: `off.product_image` drží přední fotku i fotku složení po jazycích
obalu (`selected_images` z OFF) a vlastní fotky nesou `core.media.lang` (u `PhotoKind.LABEL`
je jazyk podstata věci — je to fotka textu složení, `docs/ai.md`).

Přidání dalšího jazyka je jeden řádek v `app.i18n.supported-locales`: `OpenFoodFactsApiClient`
z něj skládá `fields` pro OFF, `off.product.name_locales` drží použitou sadu a snapshot
s neúplnou sadou je automaticky nečerstvý; zboží, na které nikdo nesáhne, dožene noční
`OffSnapshotRefreshService`. Podrobnosti: `docs/lokalizace.md`, „Název zboží po jazycích".

## Aditiva (E-čka) z OFF

`off.product.additives_tags` (OFF pole `additives_tags`, `off-additives.yaml`) doplňuje ke kartě
„Další informace" odkaz `ExternalLinkKind.E_NUMBERS` na konkrétní aditivum produktu (kód velkými
písmeny jako label, max 5, `ProductGraphQlController.externalLinksFor`) — čistě čtecí rozšíření
beze změny klientů, karta odkazy renderuje generickým cyklem. Zbytek údajů z etikety (nutriční
tabulka, složení, alergeny, vlastní zadání) je rozvojový nápad v `docs/rozvoj.md`.

## Účtenky

Zadání a rozhodnutí: `docs/rozvoj.md` („Načtení celé účtenky", „Mapování obchodního označení");
datový model `docs/datovy-model.md`, „Účtenky"; soukromí `docs/soukromi.md`, „Účtenky"; worker,
prahy a limity `docs/ai.md`, „Účtenky"; nasazení workeru `docs/nasazeni.md`.

**Slovenské účtenky a eura (2026-12):** worker čte zemi a měnu z tisku a má slovenský profil
(ověřeno na Kauflandu a na pokladně malých obchodů). Web i mobil ukazují částky v měně účtenky
s přepočtem v závorce (`docs/lokalizace.md`, „Multi-měna"). U ostatních zemí je správně jen země
a měna, rozbor řádků pro ně chybí.

**Elektronické účtenky (2026-12):** web přečte PDF daňového dokladu z Rohlik.cz v prohlížeči
a odešle jen zkontrolované položky (`frontend/.../receipts/electronic/`, `ElectronicReceiptService`;
soukromí `docs/soukromi.md`, „Elektronická účtenka"). Dál jde o běžnou účtenku, dokončit ji jde
i v mobilu. Pravidla vznikla podle jediného dokladu; zbývá `docs/rozvoj.md`, „Elektronické
účtenky: co zbývá".

**Tok:** klient nafotí účtenku po dílech (mobil: CameraX + OpenCV, web: výběr souborů), uživatel
zakryje citlivé údaje (maska vypálená do pixelů na zařízení), odsouhlasí zpracování a pošle
`POST /api/receipts` → `core.receipt` + `ai.receipt_job` → worker na PC provozovatele
(`tools/uctenky/worker.py`, `glm-ocr` jen obrázek → text, struktura regexy, kontrola součtu)
vrátí řádky → server navrhne obchod (IČO/název/adresa) a spáruje, co jde (vnitroobchodní kód,
známé „Názvy na účtenkách") → mobil upozorní lokální notifikací (WorkManager, bez GMS) →
uživatel potvrdí obchod a datum, páruje zbytek (našeptávač, nové zboží, ignorovat) → „Potvrdit
spárované" zapíše ceny (`observed_at` = čas nákupu, `evidence_kind = RECEIPT_OCR`) a naučí
označení → nespárované řádky ostatních účtenek se shodným označením dostanou návrh.

**Backend:** `ReceiptController` (upload, obrázky vlastníka), `WorkerReceiptController`
(`/api/worker/receipts/**`, strojový token `ApiTokenAuthenticationFilter`), `ReceiptGraphQlController`,
služby `ReceiptService`, `ReceiptWorkerService`, `ReceiptMatchingService`,
`ReceiptReviewService` (potvrzení po řádcích, každý ve vlastní transakci — duplicita se přeskočí,
ne shodí dávku), `ProductStoreLabelService`, `ReceiptImageRetentionService` (denně, 30 dní),
`ReceiptQueueNotifier` (e-mail provozovateli o čekajících účtenkách, `app.receipt.notify-*`).
Testy `ReceiptFlowIntegrationTest` (Testcontainers), `ReceiptPriceRowsTest`,
`ReceiptQueueNotifierTest`.

**Seznam účtenek:** `myReceipts(filter: ReceiptListFilter)` vrací jednu skupinu stavu (K vyřízení
= zpracovaná a nespárovaná, Zpracovává se, Hotové, Nezpracováno) a `filterCounts` s počty všech
skupin; podmínky skupin jsou jen v `ReceiptRepository` (`TO_REVIEW_SQL` ad.). Web i mobil
otevřou seznam na „K vyřízení", když nějaké jsou, jinak na „Vše"; čekající účtenky z telefonu
mobil ukazuje ve všech filtrech.

**Zakrytí a karta obchodu:** výchozí pás zakrytí je šrafovaný návrh, ne černá plocha (mobil
`MaskedPartImage`, web `.mask` v `receipt-mask-editor.css`). Mobilní editor (`MaskEditorDialog`)
umí jako webový posun i změnu velikosti za roh (`hitTest`/`movedBy`/`resizedTo`
v `MaskGeometry.kt`, testy `CoverageTest`). Přepínač „Zakrýt" u části (`DraftPart.masksEnabled`,
web `ReceiptPart.masksEnabled`/`effectiveMasks`) masky vypne bez smazání. V detailu účtenky se
slevou je volba „S kartou / Bez karty" — tři stavy, nevyplněno je odhad z účtenky — a
zveřejnění i změna volby se navzájem blokují, dokud druhá akce běží (`setReceiptLoyaltyCard`, web
`receipt-loyalty-card.ts`, mobil `receipt/ReceiptLoyaltyCard.kt`) a u řádku je vidět druh ceny
po slevě (`discountPriceKind`). Testy `ReceiptPriceRowsTest` a `ReceiptFlowIntegrationTest`.

**Snímání na mobilu:** první díl se uloží až po odpočtu (výchozí 2 s, volba 1–5 s v Nastavení,
`ReceiptPrefs.captureStartDelaySeconds`), během kterého rámeček účtenky drží na místě
(`CoverageTracker.updateStart`, prahy `docs/ai.md`); do té doby náhled ukazuje vodítko pro horní
okraj ve tvaru obráceného U s animací posunu (`CaptureGuide.kt`) a lištu odpočtu — prázdnou od začátku, plní se jen při účtence v klidu —, konec odpočtu
ohlásí vibrace. Při prvním snímání se otevře návod (`CaptureTipsDialog`, pak „Jak na to");
snímání za ním stojí (`ReceiptFrameAnalyzer.paused`).

**Nový obchod z hlavičky:** „Obchod tu není — přidat nový" v detailu účtenky předvyplní
formulář obchodu z `storeNameRaw`/`storeAddressRaw`/`storeIcoRaw` (mobil
`ui/receipt/ReceiptStorePrefill.kt` → `NavigationResults.storePrefill` →
`StoreFormViewModel.applyReceiptPrefill`, web `features/receipts/receipt-store-prefill.ts` →
vstup `prefill` v `app-store-picker`/`app-store-form`). Adresa chodí jako jeden řetězec
`"[ulice, ]PSČ Město"` (`tools/uctenky/result.py`) a klient ji rozkládá zpátky; řetězec se
dohledá přesnou shodou s číselníkem, ARES se sám nevolá (IČO z účtenky je sídlo firmy, ne
provozovna). Souřadnice se z adresy dohledají samy na mobilu (`scheduleGeocode`) i na webu
(`StoreForm.autoGeocode`, jen s ulicí i městem). Mapu ani jeden klient sám neotevře, pokud si to uživatel
nezapne v Nastavení (`docs/soukromi.md`, „Mapové dlaždice").
Ručně vyplněnou adresu web hledá dál až tlačítkem. Data jsou vlastní, `data_origin` zůstává `OWN`.
Potvrzení obchodu u jedné účtenky přepočítá návrh u ostatních otevřených účtenek vlastníka
(`ReceiptStoreResuggester`, na pozadí po commitu), takže druhá účtenka ze stejného, právě
založeného obchodu ho dostane navržený. Naučená vazba hlavička → obchod viz `docs/ai.md`,
„Návrh obchodu".
Výběr obchodu na detailu účtenky (web i mobil) navíc sám nabídne provozovny z OpenStreetMap
kolem adresy z hlavičky (`osmStoresAtAddress`, `docs/datovy-model.md`); vybraný kandidát
předvyplní formulář jako u nabídky v okolí (`data_origin = 'OSM_DERIVED'`), IČO se vezme
z účtenky. Web cestu `OSM_DERIVED` dřív neměl vůbec.

**EAN z účtenky** (`ReceiptLine.internalCode`, u účtenek, které ho tisknou): server podle něj
spáruje zboží (`ReceiptMatchingService.byCode`) — od 2026-11-03 i bez známého obchodu, protože
globální EAN na obchodu nezávisí (vnitroobchodní kód obchod dál potřebuje). Po potvrzení řádku
ho připíše zboží, které EAN nemá (`ReceiptReviewService.learnCode`, pravidla
v `docs/datovy-model.md`, „Uživatelská vrstva nad globálními daty"). Web i mobil ho ukážou
u řádku (u návrhu spárování „podle EAN") a předají formuláři nového zboží. Formulář pak
zkusí Open Food Facts: název z OFF v jazyce appky nahradí zkratku z účtenky a uloží se
přes `createProductFromOff`. Zboží, které kód v katalogu už má, formulář nabídne k použití
místo založení duplicity (zboží mohlo přibýt až po zpracování účtenky).
Za EAN se považuje jen `isGlobalGtin` (backend `GtinNormalization`, web `shared/gtin.ts`,
mobil `ui/common/Gtin.kt`, všude stejné pravidlo): kontrolní číslice GS1 a žádný omezený
oběh (2x, 02, 04, kupóny 05/98/99; u GTIN-14 prefix za indikátorem balení).

**EAN z hledání u řádku (2026-12-09):** většina účtenek EAN netiskne a text se mezi obchody
liší, uživatel ale zboží drží v ruce. Hledání u řádku (web `receipt-line-match`, mobil
`ReceiptLineSheet` → `ProductSearch`) proto dotaz, který je globální EAN, nehledá textem přes
`receiptLineSuggestions`, ale přes `productLookupByCode` (katalog, pak Open Food Facts). Kód
jde naskenovat: na webu `app-barcode-scanner` (kamera prohlížeče, záložně fotka), na mobilu
ikona v poli → `ROUTE_SCAN_CODE` → `NavigationResults.scannedCode`. Zboží z katalogu se vybere
jako dnes (`matchReceiptLine`, `USER`); neznámý kód „Založit nové zboží" propíše do formuláře
(web `openCreate(line, code)`, mobil `codeForNewProduct()`), kde má přednost před kódem z řádku
a formulář si z OFF dotáhne zbytek. Kód se na řádek účtenky neukládá — `learnCode` dál
připisuje jen GTIN z řádku, EAN zboží vzniká jeho založením. Rozhodnutí, co je EAN, kód z váhy
a text, dělá `classifyCodeQuery` (web `shared/code-query.ts`, mobil `ui/common/CodeQuery.kt`);
kód z váhy v obchodě se nehledá vůbec (`docs/rozvoj.md`, „Hledání podle kódu z váhy v obchodě").

**Ověřeno end-to-end (2026-09-30)** na reálných účtenkách Albert a Billa (Billa 940×3430 px
rozdělená na 5 dílů s překryvem): OCR → řádky se součtem na haléř → párování → cena s
`RECEIPT_OCR` → naučené označení v „Názvech na účtenkách".

**Profily řetězců** (`tools/uctenky/profiles/`): Albert, Billa, Kaufland, TAMDA FOODS, COOP, Tesco, pokladny WinShop a „pocet-cena" a obecný profil.
COOP ověřen 2026-11-03 na reálné účtence (COOP Hořovice, formát TIP, 2 díly). Sazba DPH
stojí před názvem a jde do `vatCode`, množství a `váhový kód:` stojí pod názvem. Váhový kód
se neposílá: není to globální GTIN a mění se s hmotností. Adresa prodejny se bere z bloku
terminálu, protože hlavička nese sídlo družstva (`docs/soukromi.md`, „Účtenky"). Řádek `PJ:`
dá formát prodejny, a tím `chainSlug` (`coop-tip`…). Profil pozná i „C00P" s nulami, jak ho OCR občas přečte (ověřeno 2026-11-03 na `glm-ocr`); název obchodu pak dostane zpět „COOP". Tamda
ověřena 2026-11-01 na reálné účtence se 66 položkami v 5 dílech, součet sedí na haléř. Tiskne
EAN u každé položky, worker ho posílá jako `internalCode`, ale jen s platnou kontrolní
číslicí (`normalize.is_valid_gtin`), protože server kontroluje jen formát. Penny jde přes
obecný profil (ověřeno 2026-11-02 na účtence s váženým zbožím). Ten umí množství nad názvem
i se značkou zadání hmotnosti `0.526 kg (E) x …`, datum a čas na dvou řádcích
a mezisoučet se zaokrouhlením nad „Celkem“. Zaokrouhlení není položka, ale do kontrolního
součtu se připočte (`Footer.rounding`), protože u hotovosti dosahuje až ±0,50 Kč.
Tesco ověřeno 2026-11-09 na reálné účtence (hypermarket, 2 díly, 24 položek, součet sedí na
haléř). Tiskne `*` místo `x`, sazbu DPH přilepenou k ceně (`227,15B`) a u váženého zboží
značku `BA`/`SC` v cenovém sloupci. Slevy Clubcard stojí až pod mezisoučtem a k položce je
váže jen prvních 17 znaků názvu (`CC LEE MIN.CUB.SYR 1`). Profil je k položce přiřadí podle
začátku názvu a označí cenu jako klubovou. Hlavička nese sídlo společnosti, a tak se adresa
neposílá; na server jde jen název prodejny („Tesco Hypermarket …“) a IČO.
WinShop (pokladní software menších obchodů) ověřen 2026-11-11 na reálné účtence Viet Han
Market (6 položek, součet sedí na haléř). Profil se pozná podle hlavičky sloupců a patičky,
ne podle obchodu, a řetězec neurčuje. Sazba DPH, kód zboží, množství a ceny stojí na řádku
NAD názvem; zaokrouhlení `ZAOK` není položka, do součtu se připočte. Kód zboží je číslo
v pokladně, ne EAN, a neposílá se. Desetinné množství netiskne jednotku, bere se proto jako
balení s varováním.
Profil `pocet-cena` (pokladna se sloupci „Polozka DPH Pocet Cena/ks Celkem") ověřen 2026-11-17
na reálné účtence farmářské prodejny (3 vážené položky masa, součet sedí na haléř). Stejně jako
WinShop se pozná podle hlavičky sloupců a řetězec neurčuje. Částky tiskne bez koncových nul
(`395`, `181,2`, `619`), proto má vlastní rozbor položek. Desetinné množství bez jednotky se
bere jako cena za kg s poznámkou na řádku (u váženého masa je to kg a cena za balení by nešla
porovnat). Zaokrouhlení stojí pod „Celkem" a do součtu se připočte. Datum v patičce má čas
před datem (`16:03:58 17.10.2026`), ten tvar od té doby čte i obecný profil.

**Čitelné názvy, odhad a kurátorství (2026-11-02):**

- **Čitelný název.** Worker posílá `labelDisplay`. Vzniká ze slovníku
  `tools/uctenky/slovnik/<jazyk>/*.tsv` a pravidel (`pretty.py`). Lokální model
  `qwen2.5:14b-instruct` (`ai_pretty.py`, tentýž jako u návrhu kategorie) ho smí jen dočistit pod kontrolou `merge`. Výsledek
  ukazuje `replay.py`. Označení, které katalog už zná, se modelu neposílá (`known-labels`)
  a zobrazí se název spárovaného zboží.
- **Odhad.** Server nespárovaný řádek zkusí spárovat jednoznačnou podobností názvu
  (`ReceiptMatchingService.unambiguousByName`, `match_source = FUZZY`). Hlídá přitom gramáž
  a EAN. Web i mobil odhad označí a nezaškrtnou ho předem.
- **Kurátorství.** Provozovatel páruje označení a upravuje slovník v `tools/uctenky/curate.py`
  přes `/api/curator/**` (`LabelCurationService`, token `LABEL_CURATOR`). Mapování
  `source = OPERATOR` platí hned a přepsat jde jen s `replace`.
- **Testy.** `ReceiptFlowIntegrationTest` (odhad, nejednoznačnost, rozpor EAN, kurátor),
  `ApiTokenAuthenticationFilterTest`, `tools/uctenky/test_worker.py` (`PrettyLabelTest`,
  `AiPrettyTest`, `CurateTest`).
- **Kalibrace.** Prahy `auto-match-*` jsou výchozí odhad, na reálném katalogu zatím
  nezkalibrované.

**Co nejméně práce s účtenkou (2026-11-03):**

- **Návrh z Open Food Facts.** EAN, který katalog nezná, ale OFF ho zná i s kategorií
  a gramáží, dá řádku návrh `match_source = OFF` bez zboží (`ReceiptMatchingService.offCandidate`).
  Klient ho ukáže s náhledem a atribucí (`ReceiptLine.offCandidate`) a zaškrtne předem. Zboží
  se založí až při „Potvrdit spárované" (`ReceiptReviewService.productFromOff` →
  `OffProductCatalogService.create`, OFF hodnoty v `core.product` zůstávají `NULL`). Odhad
  podle názvu má přednost, aby nevznikla duplicita zboží, které v katalogu už je bez EAN.
- **Předvyplnění nového zboží** (`receiptLineProductDefaults`, `NewProductDefaultsService`).
  Kategorie a gramáž se berou v tomto pořadí:
  1. řádek sám (váhové zboží, vytištěná gramáž),
  2. kategorie, na které se shodnou podobná zboží v katalogu,
  3. návrh lokálního modelu (`tools/uctenky/ai_classify.py`, `ai.receipt_line_hint`).

  OFF si formulář dotahuje sám a má přednost. Návrh modelu formulář označí poznámkou ke
  kontrole.
- **Revize na webu i v mobilu.** Řádky jsou ve skupinách (k doplnění, ke kontrole,
  připravené, hotové, ignorované). Ťuknutí nebo klik na řádek otevře panel s výchozí akcí
  (mobil `ReceiptLineSheet`, web `ReceiptLinePanel`). Průvodce „Doplnit nerozpoznané" projde
  jen řádky, na které appka sama nestačí (`guideQueue`/`nextInGuide`, testy
  `ReceiptLineSelectionTest`, `receipt-status.spec.ts`).
- **Snímání v mobilu.**
  - Displej nezhasne (`KeepScreenOn`).
  - Svítilna jde zapnout tlačítkem.
  - Detekce má dva nové pokusy pro světlou podložku: CLAHE + nižší Canny, a pruh hustého
    tisku `findTextBand`.
  - Rámeček se vyhlazuje v čase (`QuadStabilizer`).
  - Po 3 s bez nalezené účtenky appka nabídne snímání podle pevného rámečku.
  - Prahy jsou v `docs/ai.md`.
- **Testy.** `ReceiptFlowIntegrationTest` (EAN bez obchodu, OFF návrh a potvrzení, duplicita
  kódu, návrhy modelu, sousedé v katalogu), `NewProductDefaultsServiceTest`,
  `QuadGeometryTest`, `test_worker.py` (`ClassifyTest`).

**Nové rozpoznání (2026-11-03):** provozovatel vrátí zpracované účtenky do fronty
(`worker.py --requeue`/`--requeue-since` → `POST /api/worker/receipts/requeue`,
`ReceiptWorkerService.requeue`). `PROCESSED` účtenka zůstane `PROCESSED`, řádky, na které
uživatel sáhl, zůstanou (`ReceiptLineMerger`), po retenci obrázků se znovu rozebere uložený
`raw_text`. Podrobně `docs/ai.md`, „Nové rozpoznání". Testy `ReceiptLineMergerTest`,
`ReceiptFlowIntegrationTest` (`reprocessing*`, `requeuedFailedReceipt*`,
`workerResultDoesNotOverwriteHeaderSavedByOwnerMeanwhile`), `test_worker.py`
(`ReprocessTest`). Vlastník sám nové rozpoznání spustit nemůže (web ani mobil tlačítko nemají).

**Zveřejnění bez spárování (2026-11-05):** pravidla `docs/reputace.md`, „Zboží z účtenky".

- **Zboží z účtenky.** `confirmReceiptLines(publishUnmatched: true)` zapíše cenu i z nespárovaného
  řádku. Nejdřív zkusí naučené označení, jinak použije nebo založí druhovou položku
  `created_via = RECEIPT` v rozsahu řetězce (`ReceiptReviewService.receiptItemFor`,
  `ProductCatalogService.receiptItem`). Řádek s platným EAN, který nezná katalog ani OFF,
  založí globální zboží s tím kódem (`publishedLineWithUnknownEanBecomesGlobalProductWithThatCode`). Strop je vlastní (`app.receipt.max-open-items`), práh zveřejnění také
  (`app.receipt.item-confirmations`, `PublicationThresholds`; v profilu `beta` 0 = hned
  `ACTIVE`, `receiptItemIsPublishedImmediatelyWhenItsThresholdIsZero`), záloha
  a vratný obal se přeskočí (`ReceiptLineChecks`). Hledání ho řadí za ostatní shody.
- **Kontrolní součet** z workeru je na účtence (`Receipt.sumStatus`/`computedTotal`) a řídí
  předvýběr řádků. Řádky nesou `nonProduct` a `suspicious`.
- **Dopárování** `rematchReceiptItem` (`ReceiptItemRematchService`): vlastní data hned, cizí po
  dvou souhlasných hlasech (`core.product_merge_vote`, `ProductMergeVoteRepository`).
- **Testy.** `ReceiptFlowIntegrationTest` (`publishUnmatched*`, `receiptItem*`, `rematch*`,
  `workerSumCheckIsStoredOnReceipt`), `PseudonymizationServiceTest`.

**Co zbývá:**
- vlastní profily dalších řetězců (Penny prochází obecným),
- `f_evid` ve váze ceny,
- leták jako druhý zdroj označení,
- kalibrace `auto-match-*` na produkčním katalogu,
- čtení vnitroobchodních kódů řetězců (`STORE_INTERNAL`),
- ověření detekce účtenky na světlé podložce na skutečných telefonech,
- kalibrace návrhu kategorie na víc účtenkách (model 14B na testovacích datech pořád občas
  sáhne vedle, proto je to jen návrh).

## Upozornění ke zboží

Zdroj pravdy `docs/upozorneni.md` (druhy, platnost, zásady, API agenta). **Fáze 1 hotová:**

- Data: `core.product_notice` + `core.product_notice_link` (vazba na zboží a/nebo řetězec,
  šarže jako text, stav `SUGGESTED`/`CONFIRMED`), `ai.notice_source_item` (co agent už viděl
  a zpracoval, výsledek třídění). Migrace `2026-12-13/01-product-notice.yaml`,
  `02-product-notice-fixes.yaml`.
- `ProductNoticeService` — veřejné čtení (jen `PUBLISHED` v době platnosti, jen `CONFIRMED`
  vazby), moderátor (`save`/`publish`/`reject`/`withdraw`; zveřejnění maže nepotvrzené vazby).
  GraphQL `NoticeGraphQlController`: `Product.notices`, `Product.noticeBadge` (dávkově),
  `ReceiptLine.notices` (filtr podle data nákupu a řetězce účtenky), `productNotices`,
  `productNotice`, moderátorské `moderationNotices`/`saveNotice`/`publishNotice`/
  `rejectNotice`/`withdrawNotice`/`noticeDefaultValidUntil`.
- Strojové API agenta `/api/agent/notices/**` (`NoticeAgentController`, `NoticeAgentService`,
  token `NOTICE_AGENT`) — jen návrhy, denní strop `app.notice.max-agent-drafts-per-day`.
- Sloučení zboží přepojí vazby (`ProductMergeService`).
- Web: záložka „Upozornění" na `/moderation` — fronta, editor, ruční založení.
- Testy: `ProductNoticeIntegrationTest`, `ProductMergeServiceIntegrationTest`.

**Fáze 2 hotová:** agent `tools/upozorneni/` (Python, Anthropic SDK) — RSS zdroje
(`sources.json`), předfiltr a rozbor bez modelu (`feeds.py`), třídění `claude-haiku-5-5`
a návrh `claude-sonnet-5-5` se strukturovaným výstupem (`llm.py`, `prompts/`), běh
s `--dry-run`/`--url` (`agent.py`). Služba `notice-agent` v `compose.prod.yaml` (profil `jobs`,
cron). Testy `tools/upozorneni/test_agent.py` (bez sítě a bez API).

**Fáze 3 hotová** (pravidla `docs/upozorneni.md`, „Zobrazení"):

- Web: `shared/notice-display.ts` (logika, sdílí ji i moderace), `notice-badge`, `notice-card`,
  `notice-recall-alert`, `services/notice-service.ts`, stránka `features/notices/` (`/notices`),
  `receipts/receipt-line-notices.ts`; ikonka v `shared/product-thumb.ts`. Fragmenty
  `ProductNoticeFields`, `noticeBadge` v `ProductSummaryFields`/`ProductFields`, `notices`
  v `ProductDetailFields` a `ReceiptLineFields`.
- Mobil: `ui/common/ProductNoticeLogic.kt`, `ProductNoticeViews.kt`, `ui/notices/`
  (seznam), ikonka v `ProductThumb`, detail, zápis ceny po skenu, detail a řádek účtenky.
  `NOTICE_FIELDS` hlídá `GraphQlFragmentContractTest`.
- Testy: `notice-display.spec.ts`, `notice-list-filter.spec.ts` (web); mobil ruční checklist.
- Omezení: mobilní cache výsledku skenu drží stav upozornění do restartu appky.

**Fáze 4 hotová — nálezy denního agenta** (pravidla `docs/upozorneni.md`, „Nálezy z úředních
zdrojů a testů"):

- Data: migrace `2026-12-16/01-notice-findings.yaml` (`core.product_notice_i18n`,
  `core.product_notice_subject`, sloupce nálezu na `core.product_notice`, `match_method` na
  vazbě, `created_via = AGENT`, `ai.notice_source_cursor`), `02-off-source-db.yaml`
  (`off.product.source_db` — sesterské databáze OFF).
- `NoticeMatchingService` (A/B/C, ověření EAN, kategorie, zakládání přes
  `ProductCatalogService.agentProduct`), `ProductCreatedEvent` ze všech míst, kde vzniká zboží,
  `ProductNoticeService` (překlady podle jazyka requestu, filtr zemí/kategorií,
  `ownedMatches`, fronta navržených vazeb, úřední nález bez vazby), API `/findings`,
  `/config`, `/cursors`, GraphQL `myNoticeMatches`, `productNotices(countries, categories)`,
  `moderationNotices(withSuggestedLinks)`. `OpenFactsSources` + `fetchSisters` (Open
  Beauty/Pet Food/Products Facts).
- Agent `tools/upozorneni/` přepsaný: moduly zdrojů (`sources/`), `claude -p` s profily
  (`profiles/`), validace `schema.py`, systemd timer `ops/systemd/`.
- Mobil: filtr zemí a kategorií (`ui/notices/NoticeFilterSheet.kt`, `ui/settings/NoticeFilterStore.kt`),
  sekce „Týká se tvého zboží", `notice/NoticeWork.kt` (`NoticeCheckWorker`, 1× denně, jen
  přihlášený) a lokální oznámení na kanálu `product_notices`; testy čisté logiky
  `OwnNoticeLogicTest`, `NoticeFilterLogicTest`, UI ruční checklist.
- Testy: `NoticeFindingsIntegrationTest` (zadání a/b/c + ověření EAN, web do fronty, ODbL,
  filtry, dry-run, idempotence), `OpenFoodFactsServiceTest`, `tools/upozorneni/test_agent.py`.

## Akční letáky

Zdroj pravdy `docs/letaky.md` (zásady, stavy, API agenta, prahy).

- Data: migrace `2026-12-20/04-leaflets.yaml`, přečtení stránek
  `2026-12-28/01-leaflet-page-reading.yaml`.
  - `ai.leaflet_source`, `ai.leaflet`, `ai.leaflet_page`,
    `ai.leaflet_page_reading`, `ai.leaflet_item`;
  - `core.price_announcement` (mimo `agg.*`, `unit_price` GENERATED, unikát aktivní akce);
  - `created_via = LEAFLET` a scope tokenu `LEAFLET_AGENT`.
- Server:
  - `LeafletService`: příjem souboru (sha256), lease, stránky, výsledek, kandidáti přes pg_trgm
    v rozsahu řetězce, noční retence souborů.
  - `LeafletModerationService`, `LeafletApprovalService` (zboží přes
    `ProductCatalogService.leafletItem` a oznámení v jedné transakci).
  - `LeafletSourceAdminService`, `PriceAnnouncementService`.
  - REST `/api/agent/leaflets/**` (`LeafletAgentController`) a `/api/leaflets` (ruční
    nahrání, stránky pro moderátora, `LeafletController`).
  - GraphQL `LeafletGraphQlController` (moderace, zdroje pro admina, `Product.announcements`,
    `PriceAnnouncement.converted`).
  - Soubory pod prefixem `leaflets/` v `MediaStorage`.
- Agent `tools/letaky/`:
  - zdroje (`fetch.py`), rendering přes pypdfium2 + Pillow, vision model přes Messages API
    (`vision.py`, profily `deepseek`/`anthropic`), očištění výstupu (`schema.py`);
  - provoz: služba `leaflet-agent` v `compose.prod.yaml`, `ops/systemd/kvalitacena-leaflet-agent.*`.
- Web:
  - `/moderation`, záložka „Letáky" (`moderation-leaflets`, `leaflet-upload`).
  - Detail `/moderation/leaflets/:id`: `leaflet-detail-page`, `leaflet-page-viewer`
    (stránky přes `leaflet-page-images.ts` s tokenem), `leaflet-item-editor`, logika
    `leaflet-rules.ts`.
  - `/admin/leaflet-sources` (`features/admin-leaflet-sources/`, `adminGuard`).
  - Blok akcí na detailu zboží (`product-detail/leaflet-announcements.ts`,
    `shared/leaflet-price.ts`).
  - Omezení: stažená akce se u položky schváleného letáku ukáže až po obnovení stránky (API
    vrací jen `announcementId`). Leták ve frontě se neobnovuje sám, je tam tlačítko „Obnovit".
- Mobil: blok „Akce v letácích" na detailu zboží (`ui/detail/PriceAnnouncementLogic.kt`,
  `PriceAnnouncementSection.kt`). Ostatní částky v zobrazovací měně se přepočítají kurzem
  odvozeným z `converted` jednotkové ceny.
- Testy:
  - `LeafletFlowIntegrationTest`: návrh → schválení, kolize vrátí celé schválení, oznámení
    mimo agregáty, deduplikace, starý lease, role;
  - `tools/letaky/test_agent.py`.
- Omezení: regionální leták (`store_id`) a leták jako zdroj označení pro párování účtenek zatím
  nejsou. Srovnání oznámení s cenou z regálu (dodržel obchod akci?) je další rozvoj.

## Neimplementováno

Jemnější viditelnost recenzí `PUBLIC`/`GROUPS`/`PRIVATE` a `ViewerContext` (textové recenze
samotné už implementované jsou, viz „Textové recenze" výš — chybí jen odstupňování nad
binární přihlášený/anonym, dokud neexistují skupiny důvěry), skupiny důvěry, plný reputační
vzorec (jen složka `L` a `f_recency` u aktuální ceny), notifikace, lokální dodavatelé, OFF/OSM synchronizace mimo
jednorázové geokódování adresy,
`agg.price_weekly_national`, offline fronta cen na webu (mobil ji má, viz „Zápis ceny bez
signálu"), konsolidační job nad uživatelskou vrstvou
(jen datový model a fronta, vyhodnocovací pravidlo zatím není známé — viz „Uživatelská vrstva
nad globálními daty" výš), fotka jako důkaz ceny
(`core.price_observation`, `f_evid` v `docs/reputace.md` — fotky zatím váží jen na katalogový
záznam, ne na cenový zápis), další jazyky appky nad `de` (viz „Lokalizace" výš), lokální AI
(`docs/ai.md` — čtení čísel z fotek, kontrola textů, předfiltr moderace; zatím jen rozhodnutí
v docs, žádný kód — výjimkou je předfiltr fotek pro moderaci, který podle `docs/ai.md` patří
před spuštění veřejného provozu, ne až za MVP) — viz `docs/reputace.md` pro poznámku o
hodnocení kvality vs. dodavatelích. Vytěžení účtenek je z lokální AI jediná hotová úloha
(„Účtenky" výš).

Další rozvojové nápady mimo MVP (nezávazné, k realizaci až přijde řada, se stavem
NÁPAD/ROZHODNOUT/PLÁNOVÁNO/ČÁSTEČNĚ) jsou v `docs/rozvoj.md`: pojmenování slevové karty podle
obchodu, ceny předem z akčního letáku, mapování obchodního označení u letáku (u účtenky
hotové, viz „Účtenky" výš), zdroj ceny a druh důkazu
(`core.price_observation.source` dnes existuje, ale nikdo ho nečte), nákup podle receptu nebo
seznamu, údaje z etikety (nutriční hodnoty, složení, alergeny — aditiva/E-čka jako odkazy z OFF už
hotová jsou, viz výš).
