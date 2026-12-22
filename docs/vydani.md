# Vydání

Jeden zdroj pravdy pro to, jak `mobile/` dojde k publikovatelnému release APK — kde leží
podpisový klíč, jak funguje registrace balíčku v Play Console a co vydání pořád ještě blokuje.
Tenhle dokument je aktuální stav a postup, ne historie rozhodování — ta byla dřív v odděleném
plánovacím souboru mimo repo, který přestal existovat (viz `CLAUDE.md`, „Přehled projektu").

## Podpisový klíč

`applicationId` (`cz.kvalitacena`) je po prvním vydání neměnný a Android developer verification
ho sváže s **otiskem podpisového klíče** — proto je klíč jednou vygenerovaný navždy důležitý.

```bash
mkdir -p ~/.keystores
keytool -genkeypair -v -keystore ~/.keystores/kvalitacena-release.jks \
  -alias kvalitacena -keyalg RSA -keysize 4096 -validity 12000
```

- **Klíč nikdy nejde do repa** (`.gitignore`: `*.jks`, `*.keystore`, `mobile/keystore.properties`).
  Hesla jsou v `~/.gradle/gradle.properties` jako `KVALITACENA_STORE_FILE`,
  `KVALITACENA_STORE_PASSWORD`, `KVALITACENA_KEY_ALIAS`, `KVALITACENA_KEY_PASSWORD` — `mobile/
  app/build.gradle.kts` je čte přes `findProperty(...)`. **Chybí-li kterákoli hodnota,
  `signingConfig` se vůbec nezaloží** a `assembleRelease`/`bundleRelease` vyrobí nepodepsané
  APK/AAB místo pádu — stejná logika jako `jvmToolchain(17)` místo `org.gradle.java.home`:
  release build musí projít i na cizím stroji a v CI, kde klíč nikdy nebude. Pro publikaci proto
  existují samostatné tasky `:app:publishableBundle`/`:app:publishableApk` — ty na rozdíl od
  `bundleRelease`/`assembleRelease` bez klíče SELŽOU (hláška vyjmenuje chybějící
  `KVALITACENA_*` hodnotu) a po sestavení navíc ověří podpis hotového souboru
  (`jarsigner`/`apksigner`, viz „Release konfigurace `mobile/`" níž) — použij je, ne
  `bundleRelease`/`assembleRelease` přímo, kdykoli má výstup jít ven.
- **Ztráta klíče = ztráta možnosti aktualizovat aplikaci** mimo Play App Signing (viz níž). Záloha
  patří mimo tenhle stroj (např. šifrovaný cloud/USB), ne jen do `~/.keystores`.
- Otisk se zjistí přes:
  ```bash
  ~/Android/Sdk/build-tools/36.0.0/apksigner verify --print-certs \
    mobile/app/build/outputs/apk/release/app-release.apk
  ```
  (nebo rovnou `./gradlew :app:publishableApk` — vypíše totéž jako součást ověření). Klíč
  vznikl 2026-08-09, potvrzuje:
  ```
  Signer #1 certificate DN: CN=Petr Franta, OU=Petr Franta, O=Petr Franta,
    L=Hradek u Rokycan, ST=Plzensky kraj, C=CZ
  Signer #1 certificate SHA-256 digest: d6039c24d0e282d681a91d561493b30d85d5f75001d7454daf1db4b6d261770f
  ```
  Tenhle SHA-256 patří do Play Console při registraci balíčku (viz níž) — až se tam bude
  zapisovat, ověřit ho znovu ze stejného příkazu, ne opisovat odsud (kdyby se klíč někdy
  přegeneroval, tahle poznámka by zůstala zastaralá).

## Registrace balíčku (Play Console)

Google zavádí **Android developer verification** — u účtů, které už na Play publikují, bývá
ověření identity hotové automaticky; druhá část je registrace dvojice `applicationId` +
SHA-256 otisku klíče. Termíny: **30. 9. 2026** vynucování v Brazílii, Indonésii, Singapuru
a Thajsku; **2027+** globálně včetně přímých instalací APK. Na `adb install` a emulátor při
vývoji to nemá vliv.

Postup:

1. [x] `play.google.com/console` → **Settings → Developer account** — ověřit platnost identity.
   Účet `petrf` (ID 8022299090683233755) je ověřený (e-mail, telefon, identita Petr Franta).
2. [x] **Ověření vývojáře pro Android → Názvy balíčků** — `cz.kvalitacena` je zaregistrovaný,
   stav **Registrováno**, klíč u něj má stav **Ověřeno** a otisk (`D6:03:9C:24:...:77:0F`)
   souhlasí s tím, co je zapsané výš u „Podpisový klíč" — žádná kolize identity mezi stroji.
3. [x] Založit aplikaci s `cz.kvalitacena` — hotovo 2026-08-21, aplikace „Kvalita a cena"
   (ID 4974901661372614749) je v konzoli jako **Koncept**, čeština, zdarma.

Registrace balíčku aplikaci **nevydává** — jen rezervuje jméno a sváže ho s ověřenou identitou.
Store listing, Data safety, Content rating, App access a Play App Signing jsou hotové (viz
sekce níž) a AAB je nahraný — appka běží v **Internal testing**, ověřeno 2026-08-26 na reálném
zařízení proti produkci (OTP přihlášení, hledání, zápis ceny, fotka). Cesta k produkčnímu
vydání dál vede přes uzavřený test, viz „Cesta do produkce" níž.

### Ikona pro listing

Play vyžaduje 512×512 PNG ikonu appky u store listingu (jinou položku než APK ikony samotné —
ty jde nahrát ze `tools/icons/play-store-icon-512.png`, jde o stejný motiv jako Android launcher
ikona, viz `docs/branding.md`).

Feature graphic (1024×500) je hotový — `tools/icons/feature-graphic.py` (spustit
`python3 tools/icons/feature-graphic.py`), samostatný skript mimo `docs/branding.md` (banner
s textem, ne ikona), ale sdílí přes import geometrii i barvu (`#1677FF`) z `generate.py`, ať se
nikdy vizuálně nerozejdou. Výstup: `tools/icons/play-store-feature-graphic.png`.

Dva screenshoty jsou hotové — `tools/icons/final-screenshot-1-search.png` a
`final-screenshot-2-settings.png`, pořízené z debug buildu proti produkčnímu API. Krátký/dlouhý
popis appky viz „Texty pro store listing" níže.

### Texty pro store listing

Návrh, k doplnění/úpravě přímo ve formuláři Play Console — drží se jen toho, co appka dnes
skutečně umí (`docs/stav-implementace.md`), nic nepřislibuje dopředu (lokální dodavatelé apod.
ještě nejsou; textové recenze zboží už ano, ty do popisu zmínit lze).

**Krátký popis** (limit 80 znaků — ověřit počet přímo v Play Console, český text s diakritikou
se počítá znak za znak, ne byte):
```
Sleduj ceny v obchodech okolo tebe – komunitně, bez sledování uživatelů.
```

**Dlouhý popis** (limit 4000 znaků):
```
Kvalita a cena je komunitní appka pro sledování cen běžného zboží v obchodech.

Naskenuj čárový kód na cenovce, zapiš cenu a obchod — appka z toho postaví přehled aktuální
ceny, vývoj v čase a srovnání napříč obchody ve tvém okolí. Vidíš, jestli je zboží dnes levnější
nebo dražší než obvykle, a kde ho v okolí seženeš nejlevněji.

Data appky tvoří lidé, kteří appku používají — čím víc vás bude zapisovat ceny, tím přesnější
a aktuálnější přehled appka nabídne. Appka počítá s tím, že přispěvatelé dělají chyby i omylem,
proto ceny porovnává napříč víc zápisy, ne jen podle jednoho posledního.

Soukromí bereme vážně: appka uživatele mezi sebou nesleduje, polohu zpracovává jen jako
zaokrouhlenou obec/město, ne přesné souřadnice, a osobní údaje po čase pseudonymizuje.
Komunita je záměrně nastavená pozitivně — appka nenabízí veřejné negativní hodnocení lidí.

Appka je zdarma a bez reklam.
```

Kontaktní e-mail pro listing (Play vyžaduje veřejný kontakt, ne jen v `docs/podminky-uziti.md`):
`kontakt@kvalitacena.cz`.

### Past: v Play Storu svítí `cz.kvalitacena` místo názvu appky

`android:label` z manifestu platí jen pro zařízení (launcher, Nastavení → Aplikace, dialog
instalátoru). **Play Store bere název výhradně ze store listingu** a ten se začne používat, až
listing projde review — tedy s prvním rolloutem na track, který review vyžaduje (uzavřený test,
produkce). Dokud je aplikace v konzoli jako **Koncept** a běží jen v **Internal testingu**,
ukazuje Play na stránce appky i v „Spravovat aplikace a zařízení → Dostupné aktualizace" název
balíčku `cz.kvalitacena`. Není to chyba buildu — ověřit jde `aapt2 dump badging
app/build/outputs/apk/release/app-release.apk | grep application-label`, musí vrátit
`Kvalita a cena`. Vyřeší se samo s uzavřeným testem (viz „Cesta do produkce" níž).

### Nahrávaný formát a App access

Play přijímá k publikaci jen **AAB** (`./gradlew :app:publishableBundle`), ne APK — `apksigner
verify`/registrace otisku klíče výš pořád platí na APK (přímá distribuce, F-Droid, tam
`:app:publishableApk`), ale do Play Console jde nahrát bundle. Podepisuje se stejným
`signingConfig` jako `assembleRelease`.

Recenzent appky se přes OTP nedostane (žádný testovací účet předem neexistuje, kód chodí na
reálnou schránku) — ve formuláři **App access** je potřeba deklarovat, že podstatná část appky
funguje bez přihlášení: čtení GraphQL (hledání, detail produktu, ceny) je `permitAll` a
zobrazuje se i anonymně (`app.history.anonymous-max-days: 90`), přihlášení je potřeba jen pro
zápis ceny/založení záznamu.

### Play App Signing

**Zastaralé, viz níž — dřívější doporučení počítalo s volbou, kterou Play Console u nových
appek (`cz.kvalitacena` založena 2026-08-21) už nenabízí.** Doporučení bylo vygenerovat klíč lokálně
a nahrát ho do Play App Signing přes PEPK („use your own signing key"), místo aby Google
generoval a držel klíč sám — důvod: appka se má distribuovat i mimo Play (přímé APK
z `kvalitacena.cz`, F-Droid), bez vlastního klíče má dvě různé identity pod jedním balíčkem
podle distribučního kanálu.

**Realita (zjištěno 2026-08-25 při skutečném nastavování):** stránka „App integrity" se
přesunula do **Ochrana Obchodu Play → Podepisování aplikací**, a Google tam už MÁ vlastní
**podpisový klíč aplikace** vygenerovaný a aktivní („Používá se") — bez jakékoli volby PEPK
uploadu předem. `docs/branding.md`/tenhle dokument sledovaný otisk `D6:03:9C:24:...:77:0F` je
otisk NAŠEHO klíče (`kvalitacena-release.jks`), ale ten, co Play u appky drží jako „Podpisový
klíč aplikace", je jiný (`EB:67:6C:74:...:2D:E5`) — Google-spravovaný, ne náš. Sekce
„Certifikát klíče pro nahrávání" je prázdná do prvního uploadu AAB — náš klíč se zaregistruje
jako **upload key** automaticky tím, čím podepíšeme první `bundleRelease`, žádný ruční PEPK
krok není potřeba ani dostupný.

**Důsledek:** appka distribuovaná přes Play ponese Googlem spravovaný podpis (app signing
key), zatímco přímé APK z `kvalitacena.cz` ponese náš `kvalitacena-release.jks` (upload key) —
dvě různé identity mezi kanály zůstávají, jen už ne z naší volby, ale protože Google Play
App Signing je u nově založených appek povinné. Otevřené riziko k hlídání, ne vyřešené —
viz i F-Droid níž, který přidává třetí identitu.

### Data safety a Content rating — zaznamenané odpovědi

Deklarace je závazná a při každé aktualizaci se v Play Console znovu potvrzuje — odpovědi tady
zapsané, ať se příště nemusí dohledávat znovu z `docs/soukromi.md`.

**Data safety** (`docs/soukromi.md`, oprávnění `mobile/app/src/main/AndroidManifest.xml`):
žádné sdílení s třetími stranami, šifrovaný přenos (HTTPS), appka nabízí smazání účtu (web,
`docs/soukromi.md`, „GDPR"), žádná analytika třetích stran.

| Datový typ | Sbírá | Povinné? | Účel | Poznámka |
|---|---|---|---|---|
| E-mail | Ano | Povinné | Funkce aplikace, Správa účtu | Bez dočasného zpracování — ukládá se trvale (hash + šifrovaná podoba) po dobu trvání účtu |
| Přibližná poloha | Ano | Volitelné | Funkce aplikace | Manifest má jen `ACCESS_COARSE_LOCATION`; souřadnice se **neukládají** — zaškrtnuto „zpracováno dočasně" |
| Fotky | Ano | Volitelné | Funkce aplikace | EXIF včetně GPS se na serveru odstraní překódováním |
| Jiný uživatelský obsah | Ano | Volitelné | Funkce aplikace, Komunikace vývojáře | Zprávy ve vláknech zpětné vazby (od 2026-12, propojené s účtem, uživatel je smaže), ceny, katalogové úpravy |
| Adresa URL ke smazání účtu | — | — | — | `https://kvalitacena.cz/profile` (self-service smazání účtu, web) |

Crash logy a fotoaparát se **nedeklarují** — crash log appka posílá jen ručně přiloženě ke
zpětné vazbě (`crash/CrashReporter.kt`, checkbox nezaškrtnutý) jako text zprávy, který uživatel
vidí a sám odešle, fotoaparát je jen oprávnění, ne datový typ.

**Změna 2026-12 (zpětná vazba jako vlákna) — co v Play Console projít ručně:**

- [ ] **App activity → Other user-generated content**: dál „Sbírá", účel přidat „Developer
  communications" (vedle App functionality), zpracování ne dočasné, není sdíleno, uživatel může
  požádat o smazání (smazání vlákna v appce, smazání účtu).
- [ ] **App info and performance → Diagnostics / Crash logs**: neměnit — záznam o pádu jde jen
  jako text zprávy po výslovném zaškrtnutí (viz výš). Kdyby se někdy posílal automaticky,
  deklarovat jako volitelný.
- [ ] **Device or other IDs**: dál „Nesbírá" — zpětná vazba neukládá IP, identifikátor zařízení
  ani User-Agent.
- [ ] **App info and performance → Other app performance data**: technické údaje u vlákna
  (verze appky, verze Androidu, jazyk) — volitelné (zaškrtávátko), účel App functionality;
  deklarovat, pokud Play review trvá na tom, že nejde jen o součást zprávy.
- [ ] Data encrypted in transit: Ano. Users can request deletion: Ano (beze změny).
- [ ] Odkaz na zásady ochrany osobních údajů: beze změny URL, obsah aktualizován (bod 3.8, platí
  od 20. 12. 2026).
- App Store privacy: netýká se, appka je jen pro Android.

**Content rating** (IARC dotazník): kategorie Utility, žádné násilí/nahota/hazard, uživatelský
obsah + moderace potvrzeny Ano, cílová skupina 18+, appka není vládní/finanční/zdravotní.
Výsledek: nejnižší věková kategorie.

**App access**: appka nemá testovací účet předem — recenzent se přihlásí vlastním e-mailem
(passwordless OTP, účet vznikne automaticky), většina appky (hledání, detail, ceny) funguje
i bez přihlášení.

### Cesta do produkce — uzavřený test (12 testerů / 14 dní)

Osobní vývojářský účet (na rozdíl od organizačního) potřebuje před přístupem k produkčnímu
vydání **uzavřený test (Closed testing) s aspoň 12 testery, kteří jsou opt-in přihlášení
14 dní v kuse**. Interní testování (viz výš) se do téhle kvóty nepočítá — je to jen ověřovací
krok před uzavřeným testem, ne jeho náhrada.

**Stav k 2026-08-29:** appka je jen v Internal testing (1 tester, sám provozovatel), uzavřený
test zatím založený není — čeká se, až bude k dispozici 12 lidí ochotných appku 14 dní testovat.
Do té doby Play Store zobrazuje místo názvu appky `cz.kvalitacena` — viz past výš, „Texty pro
store listing".

**Nastavení tracku (Play Console):**

1. **Test and release → Testing → Closed testing → Manage track → Create track.**
2. **Testers** — buď e-mailový seznam (min. 12 adres, ručně nebo CSV), nebo Google Group.
3. **Feedback URL/e-mail** na opt-in stránce testerů — `kontakt@kvalitacena.cz`.
4. **Countries/Regions** — stačí ČR.
5. Nahrát AAB a rollout na track. Google track typicky schválí do pár hodin, max 24 h.
6. Po schválení se na kartě **Testers** objeví **opt-in URL** — ten se posílá testerům.
   **Testeři appku musí instalovat přes tenhle odkaz z Play Storu, ne jako sideloadovaný APK**
   (přímá distribuce popsaná v „Vyřešit, jak testeři dostanou instalační APK" v
   `docs/nasazeni.md`) — jinak se jejich používání do kvóty 12/14 nezapočítá.

**Past: „14 dní" je per tester, ne per track.** Pokud tester opt-in odklikne, appku pár dní
testuje a pak se odhlásí (nebo appku smaže), jeho dny se nepočítají — při novém opt-inu začíná
počítat znovu od nuly, musí to být 14 dní v kuse. Potřeba je tedy, aby všech 12 lidí zůstalo
opt-in nepřetržitě celých 14 dní, ne že se za tu dobu prostřídá víc než 12 lidí a dohromady to
dá 12×14 tester-dní. **Zvát víc než 12 lidí (14–15) jako polštář** pro toho, kdo se odhlásí nebo
appku po pár dnech smaže.

**Past: Google kontroluje genuinní zapojení, ne jen opt-in stav.** Při žádosti o produkci
(„Apply for production", dostupné na Dashboardu, jakmile podmínka běží) se ptá na tři okruhy
otázek (průběh testu, detaily appky, připravenost na produkci) a chce popsané, jak zapojení
testerů odpovídalo očekávanému chování produkčních uživatelů — sedí to přesně na „Protokol
bety" v `docs/nasazeni.md` (stejný scénář pro každého testera: OTP přihlášení, hledání, zápis
ceny z mobilu i webu, založení obchodu, fotka, `/feedback`) — mít tenhle scénář zdokumentovaný
a doložitelný pro žádost, ne jen proběhlý. Review žádosti pak trvá **do 7 dní**, občas déle.

Track a e-mailový seznam jde založit, ještě než je všech 12+ lidí potvrzených — čím dřív je
track schválený a lidé dostanou opt-in odkaz, tím dřív jim začne běžet 14denní okno. Souběh
s backend betou (`docs/nasazeni.md`, „Protokol bety") dává smysl — stejní lidé přes stejný
scénář vyřeší obě podmínky najednou, jen musí appku instalovat přes Play opt-in odkaz.

### F-Droid — otevřené riziko, ne hotový postup

F-Droid standardně staví ze zdrojáků a podepisuje **svým** klíčem, což by znamenalo třetí
identitu vedle Play App Signing a přímého APK. Cesta ven je reproducible build s vlastním
podpisem, ale F-Droid tuhle politiku (vynucenou Google registrací) veřejně napadá a věc není
uzavřená. Zapsáno jako riziko k hlídání, ne jako vyřešené.

## `targetSdk 36`

Play od **31. 8. 2026** odmítá nové aplikace i aktualizace s nižším cílovým API.
`compileSdk` je 37, `targetSdk` je od tohoto dokumentu nastavené na 36 v `mobile/app/
build.gradle.kts`. **16 KB stránky jsou ověřené jako v pořádku** — všechny nativní knihovny
v APK (`libzxingcpp_android.so`, CameraX, `androidx.graphics.path`) mají LOAD zarovnání
`0x4000`. `MainActivity.kt` už volá `enableEdgeToEdge()`; zbývá projít insety a predictive back
vizuálně na emulátoru s API 36 — ruční ověření, dosud neudělané.

## Release konfigurace `mobile/`

- **`isMinifyEnabled = true`** pro release, s `mobile/app/proguard-rules.pro` — keep pravidla pro
  `kotlinx-serialization` (`@Serializable` třídy v `network/Dto.kt`), Coil 3 a osmdroid, protože
  R8 by jinak reflexí volané třídy odstranil nebo přejmenoval.
- **`ApiConfig.BASE_URL`** je `buildConfigField` per build type (`network/ApiConfig.kt` čte
  `BuildConfig.BASE_URL`): debug `http://10.0.2.2:8080`, release `https://api.kvalitacena.cz`.
  Podobně `MAP_TILE_URL`/`MAP_TILE_ATTRIBUTION` (`ui/common/MapConfig.kt`) — ale ty jsou stejné
  pro debug i release, jde jen o `KVALITACENA_MAP_TILE_*` property s fallbackem na výchozí
  OpenStreetMap Mapnik, ne o rozdíl mezi buildy.
- **Cleartext HTTP je jen v debug variantu** — `src/main/res/xml/network_security_config.xml`
  přesunuté do `src/debug/res/xml/`, atribut `android:networkSecurityConfig` je jen
  v `src/debug/AndroidManifest.xml` (manifest merger ho přidá k `<application>` jen pro debug
  build). `android:usesCleartextTraffic="false"` v `src/main/AndroidManifest.xml` platí vždy.
- **Publikace jde přes `:app:publishableBundle`/`:app:publishableApk`, ne přímo přes
  `bundleRelease`/`assembleRelease`.** `checkReleaseSigning` selže hned na začátku (dřív než
  R8), pokud chybí kterákoli `KVALITACENA_*` hodnota; `verifyBundleSignature`/
  `verifyApkSignature` po sestavení ověří podpis hotového souboru —
  `jarsigner -verify` na AAB (bundle se podepisuje jarem, `apksigner` ho ověřit neumí;
  `-strict` nejde použít, protože náš self-signed keystore by ho i tak nahlásil jako chybu —
  kontroluje se přítomnost „jar verified" ve výstupu), `apksigner verify --print-certs` na APK.
  `apksigner` se hledá v `build-tools/36.0.0` podle `sdk.dir` v `local.properties`, s fallbackem
  na nejvyšší nainstalovanou verzi; `jarsigner` jde z JDK toolchainu (`jvmToolchain(17)`).

## Verzování a vydání

Server, web i mobil sdílejí **jednu verzi** (SemVer). Zdroj pravdy jsou dva kořenové soubory:

- **`VERSION`** — jeden řádek, aktuální verze (např. `0.2.0`).
- **`CHANGELOG.md`** — seznam změn podle vydání, formát [Keep a Changelog](https://keepachangelog.com/cs/),
  text česky (konvence repa). Každá položka na jednom řádku, nepovinně s dotčenými částmi na
  konci — `- Text změny (server, web, mobil)`. Sekce `## [Nezveřejněno]` se do appek negeneruje.

`node tools/version/sync.mjs` z obou přepíše sedm commitovaných výstupů — needituj je ručně:

| Výstup | Co obsahuje |
|---|---|
| `backend/build.gradle` | `version = '...'` |
| `frontend/package.json` | `"version": "..."` |
| `frontend/package-lock.json` | verze projektu v kořeni a v `packages[""]` (`npm ci` ji nekontroluje, bez přepisu by tiše zastarala) |
| `frontend/src/app/version.ts` | `APP_VERSION` — skript spustí `frontend/tools/version/write-version.mjs` |
| `mobile/app/build.gradle.kts` | `versionCode`, `versionName` |
| `frontend/src/app/changelog.generated.ts` | seznam změn pro `/changelog` na webu |
| `mobile/app/src/main/assets/changelog.json` | totéž pro „Novinky" v appce (`ui/about/ChangelogScreen.kt`) |

`versionCode` se odvozuje `major*10000 + minor*100 + patch` (0.2.0 → 200) — **druhý upload
stejné verze do Play vyžaduje bump patche**, protože `versionCode` samostatně zvednout nejde.
Skript končí chybou, pokud nejnovější vydání v `CHANGELOG.md` nesouhlasí s `VERSION`, nebo
pokud narazí na víceřádkovou položku (parser umí jen jeden řádek na položku). CI to hlídá
stejně jako `graphql-codegen` — job „Verze a changelog" spustí skript a `git diff --exit-code`.

Appka verzi čte takto — beze změny, jen doplněno o odkaz na seznam změn:
- **Web** — `frontend/tools/version/write-version.mjs` z `package.json` při `npm start`/`npm
  run build` (přes `pre*` npm hooky) vygeneruje `src/app/version.ts`, odkud čte
  `features/about/about-page.ts`, patička (`app.ts`, odkaz na `/changelog`) i
  technické údaje vlákna zpětné vazby (`core.feedback_thread.tech_info`).
- **Mobil** — appka čte `BuildConfig.VERSION_NAME` (`ui/about/AboutScreen.kt`,
  `ui/feedback/FeedbackViewModel.kt`, `crash/CrashReporter.kt`) i `BuildConfig.VERSION_CODE`
  (`ClientVersionInterceptor`, hlavička `X-Client-Version` — `ClientVersionFilter` na serveru
  ji porovnává s `app.client.min-android-version` a starý klient zablokuje srozumitelnou
  obrazovkou, ne nesrozumitelnou chybou z každého jednotlivého volání).
- **Server** — `springBoot { buildInfo() }` (`backend/build.gradle`) vystaví verzi (a commit,
  je-li build spuštěn s `GIT_SHA` v prostředí) na `/actuator/info` (`permitAll`).

### Model větvení

Trunk-based — `main` je vždy vydatelná, žádné dlouhé větve (dependabot PR se merguje rovnou do
`main`). Vydání = anotovaný git tag `vX.Y.Z` na `main`.

Od 2026-09-04 je `main` chráněná GitHub rulesetem „Ochrana main": zápis jde jen přes pull
request se všemi 5 povinnými status checky zelenými (Backend, Frontend, Mobile, Dokumentace,
Verze a changelog) — bez výjimky, i admin má `bypass: never`. I release commit „Vydat X.Y.Z"
proto jde přes krátkodobou větev a PR, ne přímým pushem na `main` (`Postup vydání` níž).

**Tag se zakládá až PO mergi PR, nikdy před ním.** GitHub umí commitu při mergi dát nový hash i
u čistě dopředného sloučení jediného commitu (ověřeno v praxi na vydání 0.7.2 — metoda „Create
a merge commit" nad rychle-přetočitelnou větví přesto vytvořila nový hash se stejným obsahem,
místo aby dvouprocesový merge commit nebo beze změny protáhla původní). Tag založený před mergí
by tak ukazoval na commit mimo historii `main` a musel by se znovu zakládat a force-pushovat
(přesně to se u 0.7.2 stalo). Založení tagu až na skutečném tipu `origin/main` po mergi je
navíc jediný způsob, jak umožnit rebase/fixup PR před schválením bez dopadu na tag.

### Postup vydání

1. Doplnit položky do `## [Nezveřejněno]` v `CHANGELOG.md`, přejmenovat na
   `## [X.Y.Z] – <datum>`.
2. Zapsat `X.Y.Z` do `VERSION`.
3. `node tools/version/sync.mjs` — přepíše všech sedm generovaných výstupů.
4. Založit větev `release/X.Y.Z` z `main`, commit „Vydat X.Y.Z", push, otevřít PR (`gh pr
   create`) — **ne** commit/tag/push přímo na `main`, ruleset by ho stejně odmítl.
5. Počkat na všech 5 CI checků a PR smergovat (metoda mergnutí je jedno — squash, merge i
   rebase mohou dát commitu nový hash, řeší se dál).
6. `git fetch origin main`, ověřit, že tip `origin/main` je skutečně commit „Vydat X.Y.Z", a
   teprve na něj založit tag: `git tag -a vX.Y.Z <sha-z-origin/main> -m 'Verze X.Y.Z'` +
   `git push origin vX.Y.Z`.
7. Lokální `main` dorovnat na `origin/main` (`git merge --ff-only`, případně `git reset --hard
   origin/main`, pokud commit z kroku 4 zůstal i na lokální `main` s jiným hashem než po
   mergi). Dočasnou větev `release/X.Y.Z` smazat lokálně — na originu ji GitHub smaže sám
   (`delete_branch_on_merge`).

### Z čeho stavět

- **Server**: `./ops/deploy.sh X.Y.Z` (viz `ops/README.md`) — aktualizuje repo na tag, sekvenčně
  sestaví backend a web (`docs/nasazeni.md`, „Sekvenční build"), před migrací zazálohuje
  databázi a média, spustí a ověří `/actuator/health`/`/actuator/info` proti `version`/`commit`.
  Nakonec sestaví a ověří nastavené agenty (`ops/README.md`, „Agenti").
  Cesta zpět je `./ops/rollback.sh <předchozí verze> [--restore-db]` (`ops/README.md`,
  „rollback.sh" — kdy stačí vrátit kód a kdy je potřeba i databáze). Ruční ekvivalent, když je potřeba
  krok po kroku: `git checkout vX.Y.Z`, `export GIT_SHA=$(git rev-parse --short HEAD)`,
  `docker compose -f compose.prod.yaml build backend && docker compose -f compose.prod.yaml build
  web && docker compose -f compose.prod.yaml up -d`.
- **Mobil**: `git checkout vX.Y.Z`, `./gradlew :app:publishableBundle` na lokálním PC (podpisový
  klíč viz výš — na rozdíl od `bundleRelease` bez něj task rovnou selže, ne tiše nepodepíše).
  Ověření: „O aplikaci" ukazuje `X.Y.Z (versionCode)`.

### Hotfix už vydané verze

Když `main` mezitím utekl dál a je potřeba opravit jen vydanou verzi:

```bash
git checkout -b release/X.Y.x vX.Y.Z
# oprava, VERSION → X.Y.(Z+1), node tools/version/sync.mjs
git tag -a vX.Y.(Z+1) -m 'Verze X.Y.(Z+1)'
```

Opravu pak cherry-pickovat zpět do `main`. Větve `release/X.Y.x` vznikají **jen v tomhle
případě**, ne u každého běžného vydání.

### Mobil smí zaostávat za serverem

Kvůli Play review nebo uzavřenému testu může appka v obchodě běžet na starší verzi, než jaká je
nasazená na serveru — to je žádoucí a je to hned vidět (appka i server ukazují svou verzi).
Kompatibilitu hlídá `X-Client-Version` + `app.client.min-android-version` (`ClientVersionFilter`),
což je teď čitelný `versionCode` (např. `200` = „aspoň 0.2.0").

Že se kontrakt změnil, pozná CI: `GraphQlSchemaContractTest` (job Mobile) validuje každý dotaz
z `GraphQlClient.kt` proti `schema.graphqls`. Když po změně schématu spadne, není to jen pokyn
upravit dotaz v appce — už vydané appky ten starý dotaz posílají dál. Buď změnu udělat zpětně
slučitelně (pole nejdřív jen přidat, staré nechat), nebo s vydáním serveru zvednout
`app.client.min-android-version`. Test hlídá jen dotazy aktuálního zdrojáku, ne appek v terénu.

**První skutečné použití gate: 0.5.0.** Do vydání 0.5.0 byl `app.client.min-android-version`
natvrdo `0` (kontrola vypnutá) — appka byla jen v Internal testing (1 tester, sám
provozovatel), žádné APK se starším kontraktem nebylo skutečně v terénu. `rateProduct(grade:)`
se v 0.5.0 přejmenovalo na `rateProduct(stars:)` a zároveň otočilo význam škály (1 = nejlepší →
5 = nejlepší, docs/reputace.md) — starší appka by proti novému serveru tiše zapisovala obrácené
hodnocení, ne zjevnou chybu, takže `min-android-version` je od 0.5.0 poprvé nastavené na
skutečný `versionCode` (`500`), ne na `0`.

**Další použití: zpětná vazba jako vlákna (2026-12).** Odstraněné `submitFeedback`/`feedbackChallenge`
nahradila vlákna, proto je `min-android-version` zvednuté na `1500` (0.15.0). Starší appka by jinak
fungovala, jen formulář zpětné vazby by končil chybou. Tag `v0.15.0` má ještě `500`, změna přišla
až po něm.

## Co vydání pořád blokuje

Produkční backend běží od 2026-08-24, appka je nahraná a funkčně ověřená v Internal testing
(viz „Cesta do produkce" výš) — jediné, co teď brání **způsobilosti appky na Play Console**
(tj. přechodu z Internal testing na produkční track), je **uzavřený test s 12 testery po dobu
14 dní**, viz tamtéž. Než se sežene 12 lidí, appku na Play jinak nic nebrzdí.

Tohle je jen podmínka Play Console, ne celkový checklist veřejného spuštění appky — širší
provozní připravenost (SMTP, obrana proti spamu, indexace, ...) sleduje samostatně
`docs/nasazeni.md`, „Zbývá".
