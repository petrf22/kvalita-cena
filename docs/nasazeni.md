# Nasazení do produkce

Checklist věcí, které nejde (nebo nemá smysl) udělat v kódu předem — buď proto, že závisí na
konkrétním poskytovateli, který ještě není vybraný, nebo proto, že jde o skutečný krok mimo
repozitář (platba, DNS záznam, e-mailová schránka). Základní příprava serveru a
Dockerfily/`compose.prod.yaml` jsou hotové (`docs/vydani.md` řeší mobilní release/podpis,
tenhle dokument produkční hosting backendu a webu).

Odškrtávej rovnou v tomhle souboru a commituj. Naprostá většina souboru je dnes hotová a
ověřená (odškrtnuté položky se schválně nemažou — jsou to i záznamy CO a KDY bylo rozhodnuto/
ověřeno) — **aktivně nehotové jsou jen položky ze sekcí níž, shrnuté tady:**

## Zbývá

- [ ] **Zřídit heartbeat záloh na healthchecks.io** — skripty i workflow dostupnosti jsou
  hotové (2026-11-16), chybí účet, dvě kontroly a jejich adresy v `.env` na serveru
  a v `~/.config/kvalitacena/pull-backup.env` na PC (`ops/README.md`, „Monitorování").
- [ ] **Smazat nešifrované kopie `kvalitacena-prod.env`** — na lokálním PC (`shred -u`), na
  externím disku a na NAS, až bude ověřená šifrovaná záloha z `ops/pull-env.sh`.
- [ ] **Zapnout ostrou Content-Security-Policy** — `frontend/Caddyfile` ji od 2026-11-16 posílá
  jen jako `Content-Security-Policy-Report-Only`. Projít web s otevřenou konzolí prohlížeče
  (přihlášení, hledání, detail zboží s grafem a fotkami, mapa obchodu, zápis ceny, účtenka,
  zpětná vazba); až konzole nehlásí žádné porušení, přejmenovat hlavičku na
  `Content-Security-Policy`.
- [ ] Před veřejnou betou vrátit `SPRING_PROFILES_ACTIVE` na `prod` a povolit indexaci
  (sekce 4).
- [ ] **Zpětná vazba jako vlákna (2026-12) — při nasazení:**
  1. PŘED nasazením stáhnout export staré tabulky (migrace `2026-12-20/01-feedback-threads.yaml`
     převede jen hlášení přihlášených a tabulku smaže):
     ```bash
     umask 077
     docker compose -f compose.prod.yaml exec -T postgres sh -c \
       'psql -U "$POSTGRES_USER" -d kvalitaacena -v ON_ERROR_STOP=1 -c "COPY core.feedback TO STDOUT WITH (FORMAT csv, HEADER)"' \
       > ~/feedback-export-$(date +%F).csv
     ```
     Soubor pak stáhnout mimo server (`scp`), ne do repa — mohou v něm být kontaktní e-maily.
  2. Označit správce zpětné vazby (oddělené od moderátora, stejná past s kanonickým handlem
     jako u moderátora níž):
     `UPDATE auth.app_user SET is_admin = true WHERE public_handle = '<kanonický handle>';`
  3. Do `.env` na serveru doplnit `FEEDBACK_NOTIFY_EMAIL=<adresa správce>` pro souhrnný
     e-mail o nových zprávách (prázdné = nic se neposílá). Nová tajemství nejsou potřeba —
     pseudonymy se odvozují z `JWT_SECRET`.
  4. `app.client.min-android-version` je v kódu zvednuté na 1500 (`docs/vydani.md`, „Mobil smí
     zaostávat za serverem"), protože starší appka volá odstraněné `submitFeedback`. Tag `v0.15.0`
     to ještě neobsahuje — nasadit až verzi po něm, a to až bude appka 0.15.0 v Play ke stažení.
- [ ] Před veřejnou betou vyměnit SMTP Gigaserveru za dedikovaného poskytovatele (sekce 4).
- [x] **Posílit obranu formuláře zpětné vazby proti spamu** — hotovo 2026-09-01, **od 2026-12
  nahrazeno** vlákny jen pro přihlášené (`docs/soukromi.md`, „Zpětná vazba"); body 2–4 níž už
  v kódu nejsou, bod 1 (`ClientIpResolver`) dál slouží OTP a účtu. Původní čtyři vrstvy:
  1. **Oprava obejitelného `X-Forwarded-For`** — `FeedbackRateLimiter`/`OtpRateLimiter` a
     spol. braly první položku hlavičky, kterou si klient mohl sám dopsat, protože Caddy
     (`frontend/Caddyfile`) k ní ve výchozím nastavení jen připojuje. Opraveno na dvou
     místech: Caddy teď hlavičku PŘEPISUJE (`header_up X-Forwarded-For {remote_host}` u
     obou `reverse_proxy` bloků) a sdílený `ClientIpResolver`
     (`app.security.trusted-proxy-count`, výchozí 1) čte hodnotu zprava, ne první zleva —
     druhá pojistka, kdyby se Caddy oprava někdy omylem odstranila. Nasazeno ve
     `FeedbackGraphQlController`, `AuthController`, `EmailChangeController`,
     `AccountController` — díra se netýkala jen feedbacku, ale i OTP limiteru 20/hod/IP.
  2. **Vrstvené rate limity** (`FeedbackRateLimiter`, `app.feedback.*`) — IP/den (5), podsíť/den
     (IPv4 /24, IPv6 /48, 10), globálně/hod a globálně/den přes VŠECHNA anonymní odeslání
     (60/300, netýká se přihlášených), uživatel/den beze změny (20).
  3. **Proof-of-work výzva** (`FeedbackChallengeService`, GraphQL `feedbackChallenge`) místo
     CAPTCHY, kterou appka nesmí použít (`docs/soukromi.md`, žádné externí skripty třetí
     strany) — klient hledá `nonce`, pro které má `SHA-256(salt + ":" + nonce)`
     `app.feedback.challenge.difficulty` (výchozí 18) vedoucích nulových bitů. Token nese
     výzvu podepsanou HMAC odvozeným z `JWT_SECRET` (žádná nová env proměnná), replay brání
     krátkodobá cache použitých saltů. Implementováno na webu (`shared/proof-of-work.ts` +
     Web Worker) i mobilu (`ui/feedback/ProofOfWork.kt`) — obě definice musí zůstat bit-přesně
     stejné jako backend, ověřeno pevným testovacím vektorem na všech třech místech.
     `app.feedback.challenge.required` je `true` v `application-prod.yml`, `false` v
     `application-beta.yml` (starší testerské APK bez PoW appka dál přijme, jen ho skóruje
     jako podezřelé — viz níž) a `false` v dev `application.yml`.
  4. **Skórování a karanténa** (`FeedbackSpamDetector`, `core.feedback.spam_score`/
     `spam_reasons`/`quarantined_at`) — honeypot pole `website` (jen web,
     `feedback-page.html`, schované CSS ne `hidden` atributem), chybějící/neplatná/podezřele
     rychlá výzva, duplicitní zpráva za 24 h (`message_hash` — SHA-256 ZPRÁVY, nikdy IP), moc
     odkazů nebo zpráva tvořená jen odkazem. Skóre nad práh (`app.feedback.spam.quarantine-
     threshold`, výchozí 50) jde do karantény, NE se tiše zahodí — moderátor má na
     `/moderation` novou záložku „Podezřelé" s viditelným důvodem a cestou zpět
     (`setFeedbackQuarantined`), stejný princip jako `resolveFlags DISMISSED` u nahlášení.
     Přihlášený odesílatel má vždy skóre 0 (prošel OTP, má vlastní limit).
- [ ] Po spuštění bety sledovat, kolik bezkódového zboží uvízne v DRAFTu (sekce 4) —
  anonymní zápisy se od teď do prahu potvrzení nepočítají (`docs/reputace.md`).
- [ ] **Před spuštěním veřejného provozu doplnit předfiltr fotek pro moderaci** (`docs/ai.md`,
  „Úlohy a jejich pořadí") — dnes žádný kód, jen rozhodnutí v docs. `docs/ai.md` ho sám
  označuje za předpoklad veřejného provozu (kapacita moderace jednoho člověka), ale dřív tu
  chyběl — nebyl vidět mezi ostatními blokátory.
- [ ] **Nastavit retenci provozních/access logů** — appka dnes nemá definovanou politiku pro
  obecné logy (kontejnerový `stdout`, žádná `docker logging` konfigurace v
  `compose.prod.yaml`, Caddy bez access logu). IP data pro rate limiting (OTP) jsou
  jiná věc a mají krátkou životnost v paměti (`OtpRateLimiter`, nejvýš 1 hodina, nepřežije
  restart; zpětná vazba IP nepoužívá vůbec) — ale širší provozní logy zatím ne. Doplnit před veřejnou
  betou, ať `docs/zasady-ochrany-osobnich-udaju.md` může slíbit konkrétní číslo místo
  „krátkodobě".

Zbytek dokumentu jsou dokončené kroky s datem rozhodnutí/ověření — hodí se jako runbook, kdyby
se stejný postup dělal znovu (nový server, obnova po havárii), ne jako aktuální TODO list.

**Pořadí sekcí 1–4 je tematické, ne sekvenční — tři závislosti mezi nimi jsou tvrdé a nevratné:**

1. **Datum účinnosti (sekce 1) musí být nasazené DŘÍV, než vznikne první účet (sekce 4).** JIT
   registrace při první úspěšné verifikaci OTP zapisuje `terms_accepted_at`/`terms_version` —
   účet založený na buildu s `[DOPLNIT DATUM ZVEŘEJNĚNÍ]` má souhlas s dokumentem bez data
   účinnosti, opravitelné jen novou verzí podmínek, ne editací starého data zpětně.
2. **`EMAIL_HASH_PEPPER` (sekce 1) musí být finální před úplně prvním účtem, včetně vlastního.**
   Pozdější změna hodnoty = ten účet je navždy nepřihlásitelný (viz sekce 1 níž).
3. **Bez fungujícího SMTP (sekce 3) se nepřihlásí nikdo, včetně provozovatele** — appka
   nastartuje i s neplatnými SMTP údaji, ale `POST /api/auth/otp/request` je transakční a
   odeslání e-mailu je uvnitř transakce; chyba SMTP shodí celý požadavek dřív, než se výzva
   vůbec uloží. Nemá to obchvat přes DB (žádný seed účet), jen dočasnou berličku popsanou
   v sekci 3.

Doporučené pořadí prací: rozjet server (sekce 2) proti IP, ne proti doméně, ať se nejpravděpodobnější
selhání (build appky na serveru, viz sekce 2) neřeší zároveň s laděním DNS a Let's Encrypt limitů;
teprve pak přepnout DNS a TLS; SMTP (sekce 3, poskytovatel je už vybraný — Gigaserver) doplnit
spolu s TLS krokem; datum účinnosti a zapnutí bety (sekce 1 a 4) nechat jako poslední krok těsně
před první pozvánkou.

## 1. Nezávislé na poskytovateli (jde udělat kdykoli předem)

- [x] **Zřídit `kontakt@kvalitacena.cz`** — hotovo 2026-08-22, schránka u Gigaserveru (tarif
  Smart), přesměrování na osobní Gmail. Heslo ke schránce je mimo repo (~/.config/kvalitacena),
  ne v `.env` — používá se jen jednorázově přes webmail/přeposílání, appka na ni sama nepíše.
  Tahle schránka je teď zároveň SMTP účet pro OTP e-maily, viz sekce 3.
- [x] **Doplnit datum účinnosti** — hotovo 2026-08-24, „Platí od 24. srpna 2026." na všech pěti
  místech (`docs/podminky-uziti.md`, `docs/zasady-ochrany-osobnich-udaju.md`,
  `frontend/.../terms-page.html`, `frontend/.../privacy-page.html`,
  `mobile/.../values/strings.xml`) — týž den, kdy appka reálně jde do uzavřené bety.
- [x] **Vygenerovat produkční tajemství** — ověřeno 2026-08-28: `JWT_SECRET`/`EMAIL_HASH_PEPPER`/
  `EMAIL_ENC_KEY` v `.env` na serveru mají délku 44 znaků (odpovídá `openssl rand -base64 32`).
  **Uloženo mimo server od 2026-08-29**: `backup/kvalitacena-prod.env` (lokální PC, odtud dál na
  externí disk a NAS stejnou cestou jako zálohy databáze/médií výš). Vědomý kompromis oproti
  původnímu doporučení (heslo manažer/šifrovaný trezor) — nešifrovaný soubor na třech místech
  místo trezoru s přístupovou kontrolou, ale řeší hlavní riziko (výpadek/reinstalace serveru).
  Přesun do skutečného heslo manažeru zůstává volitelné vylepšení, ne blokující krok.
  **Od 2026-11-16 šifrovaně**: kopii stahuje `ops/pull-env.sh` rovnou do
  `backup/kvalitacena-prod.env.gpg` (AES-256, heslo ve správci hesel) — `EMAIL_ENC_KEY` v čistém
  textu vedle zálohy databáze znamenal, že kdo má složku `backup/`, přečte e-maily všech
  uživatelů (`ops/README.md`, „`pull-env.sh`").
- [x] **SMTP pro OTP e-maily: Gigaserver, ne dedikovaný poskytovatel** — rozhodnuto 2026-08-22.
  Použije se schránka `kontakt@kvalitacena.cz` (sekce výš) jako SMTP účet, `mail.gigaserver.cz`
  port **587** (STARTTLS). Detaily a past s portem 465 viz sekce 3. Výměna za Resend/Postmark
  je odložená na „Před Fází 3" níž — dnes odpadá registrace i ověření odesílací domény.
- [x] **VPS poskytovatel: Hetzner Cloud**, ne Gigaserver (kde appka má doménu i e-mail) — záměrně
  jiný dodavatel, ať jeden výpadek nevezme server, doménu i kontaktní schránku pro GDPR žádosti
  naráz. Nejlevnější spolehlivá varianta s perzistentním diskem (appka fotky drží mimo databázi
  na disku, `docs/datovy-model.md` — PaaS s efemérním filesystémem jako Cloud Run/Heroku nejde
  použít), servery v EU (Německo/Finsko — sedí k tomu, jak appka od začátku řeší lokalitu dat).
  Odhad „4–5 €/měsíc" z dřívějška je po dubnovém zdražení Hetzneru (~+36 %, vyšší ceny DRAM)
  zastaralý — počítat spíš s 5–6 € + DPH. **Instance minimálně 2 vCPU / 4 GB RAM** (např. CX23
  nebo ARM CAX11) — ne kvůli běhu appky samotné, ale protože `compose.prod.yaml` staví backend
  i frontend přímo na serveru (Gradle + `ng build`); přidat i **2 GB swap** jako pojistku proti
  OOM při buildu, ať selhání vypadá jako pomalý build, ne jako nesouvisející pád. Založit účet,
  instanci s KVM + SSD. **Účet zřízený 2026-08-22**, instance zatím ne (sekce 2).
  **Past:** Hetzner blokuje odchozí porty **25 a 465** na všech cloud serverech (proti zneužití
  pro spam); odblokování jde žádat podporou až po měsíci provozu a první zaplacené faktuře.
  Port **587** blokovaný není — proto SMTP níž běží přes něj, ne přes 465 z údajů schránky.

  **Přechod na CAX11 (2026-10-28).** Původní instance byla omylem **CPX22** (řada „Regular
  Performance", 19,49 € + IPv4 0,50 € měsíčně bez DPH — zhruba trojnásobek odhadu výš) místo
  doporučené CX23/CAX11. Hetzner účtuje paušálně za existenci serveru (i vypnutého), ne za
  provoz, takže nízká návštěvnost cenu nesnižuje. Rescale na menší typ nejde — Hetzner neumí
  zmenšit disk (CPX22 80 GB, CX23/CAX11 40 GB), proto nová instance a obnova ze zálohy. Teď
  běží **CAX11 (ARM, Falkenstein)**; images (`postgres`, `eclipse-temurin`, `node:*-alpine`,
  `caddy`) i nativní balíčky z `package-lock.json` mají arm64 variantu, build prošel napoprvé.
  Primary IPv4 `178.105.119.39` se převedla na nový server (jde jen v rámci jedné lokality),
  DNS se neměnilo; doména nemá AAAA záznam, IPv6 se proto nepřenášela. Na serveru je repo
  klonované přes HTTPS (repo je veřejné, `deploy.sh` jen stahuje) — deploy klíč odpadl.
  Starý CPX22 je smazaný (ověřeno v Console 2026-12-28). **Úspora je na faktuře vidět až
  s měsíčním zpožděním:** Hetzner fakturuje celé kalendářní měsíce a fakturu vystavuje až 28 dní
  po jejich konci, a v měsíci migrace se platí oba servery (CPX22 už byl na měsíčním stropu).
  Faktura z 28. 11. na 20,78 € tak patří ještě říjnu (CPX22 19,49 + IPv4 0,50 + 82 hodin
  CAX11 0,79), není to další zdražení. Za celý měsíc se samotným CAX11 čekat zhruba 6,49 € bez DPH
  (5,99 + IPv4 0,50; sazba CAX11 na faktuře je 0,0096 €/h, měsíční strop je z webových přehledů).
  Pasti, které migrace odhalila:
  - **Typ nejde vybrat:** v průvodci byla celá řada Cost-Optimized (CX i CAX) zašedlá s „Not
    available. Please choose another location or type." — dostupnost se liší podle lokality
    a pro převod IP musí nová instance stát ve STEJNÉ lokalitě jako stará. Ceny v průvodci
    jsou včetně 21 % DPH, faktura (reverse charge) bez něj.
  - **Záloha nešla obnovit na čistou instanci** — `core.norm_text` měla natvrdo OID slovníku
    unaccent, opraveno migrací `2026-10-28/01-norm-text-portable.yaml`; postup pro starší
    zálohy v `ops/README.md`, „Zkouška obnovy". Srpnová zkouška obnovy to nechytila nejspíš
    proto, že čerstvá databáze tehdy náhodou přidělila slovníku stejný OID.
  - **Build cache Dockeru** narostla za dva měsíce na 21,6 GB (images 1,4 GB) — na 40GB disku
    by zaplnění jako první zastavilo zálohy; `ops/deploy.sh` ji od té doby uklízí.
  - **Lokální `pull-backup.sh` neběžel od 2026-09-19** — repo se na PC přestěhovalo do
    `~/pracovni/github/kvalita-cena` a crontab volal starou, neexistující cestu. Shell selhal
    už na přesměrování logu, takže skript (a s ním i notifikace o zastaralé záloze) se vůbec
    nespustil. Po přesunu repa na lokálu vždy zkontrolovat `crontab -l`.
- [x] **Vybrat cíl pro offsite zálohu** (jiný poskytovatel než Hetzner výš, ať jeden výpadek
  nevezme obojí) — **rozhodnuto 2026-08-29**: místo placeného cloudu (B2/S3) putují zálohy na
  lokální PC uživatele (`ops/pull-backup.sh`, lokální cron denně ve 21:00 — viz `ops/README.md`)
  a odtud uživatel ručně kopíruje na externí disk a domácí NAS. Jiný fyzický nosič i lokace než
  Hetzner, splňuje účel (jeden výpadek nevezme zálohu s appkou) bez měsíčního poplatku navíc —
  přijatelné pro projekt bez rozpočtu, `ops/backup.sh` na serveru drží zálohy jen 14 dní
  (`RETENTION_DAYS`), takže tahle cesta musí běžet průběžně, ne jednorázově. Lokální kopie ale
  taky není „všechno navždy" — `ops/pull-backup.sh` má GFS retenci (denní 30 dní → týdenní do
  6 měsíců → měsíční do 2 let, pak smazáno, `ops/README.md`, „Retence a úklid"), takže obnova
  starého stavu jde jen do 2 let zpět, ne do libovolně staré historie.

## 2. Po výběru VPS

Doporučeno rozjet appku nejdřív **proti IP, bez DNS** (kroky 1–3 níže), a teprve pak přepnout
domény na server (krok 4) — build appky na serveru je nejpravděpodobnější místo prvního selhání
(viz „Sekvenční build" níž) a není důvod to ladit ve chvíli, kdy doména už míří na prázdnou IP.

1. [x] Založit server, nainstalovat Docker + Docker Compose plugin, non-root uživatel se
   SSH klíčem, `ufw` (22/80/443), `unattended-upgrades`, **2 GB swap** (viz sekce 1 výš) —
   ověřeno 2026-08-28 (Hetzner IP `178.105.119.39`, uživatel `kvalitacena`, `free -h` ukazuje
   2 GB swapu, Docker 29.7.2 + Compose v5.5.0 běží). `ufw`/`unattended-upgrades` samo se
   nedalo ověřit bez roota, ale zvenku odpovídají jen porty 22/80/443. **Od 2026-10-28 běží
   appka na nové instanci CAX11** se stejnou IP (sekce 1, „Přechod na CAX11"); nastavená
   stejně, navíc ověřeno `rrsync` a Docker 29.9.2 + Compose v5.6.1. Postgres publikuje port jen na
   `127.0.0.1` (SSH tunel z DBeaveru, `ops/README.md`, „Přístup k DB z DBeaveru") — port
   publikovaný Dockerem obchází `ufw`, holé `5432:5432` by DB otevřelo do internetu.
2. [x] `git clone` repa na server, `cp .env.example .env`, doplnit — ověřeno 2026-08-28
   (`.env` existuje, `POSTGRES_PASSWORD` má 64 znaků = `openssl rand -hex 32`, `SITE_ADDRESS`/
   `API_ADDRESS` jsou finální `https://` domény a `SPRING_PROFILES_ACTIVE=prod,beta` — tedy
   rovnou cílový stav kroku 5 níž, ne mezikrok proti IP):
   - `POSTGRES_USER`/`POSTGRES_PASSWORD` — libovolné silné heslo (bez znaku `$`, viz níž), jen
     pro appku samotnou
   - `JWT_SECRET`/`EMAIL_HASH_PEPPER`/`EMAIL_ENC_KEY` — hodnoty vygenerované v kroku 1 výš
   - `SITE_ADDRESS=http://<IP serveru>`, `API_ADDRESS` **zatím nevyplňovat** (default
     `http://api.localhost` v `.env.example`/`compose.prod.yaml`) — adresy s explicitním
     `http://` schématem Caddy nechá jen na `:80`, ACME se vůbec nespustí, takže tahle fáze
     nemůže vyčerpat žádný rate limit Let's Encrypt
   - `SPRING_PROFILES_ACTIVE=prod,beta` (viz sekce 4)

   **`POSTGRES_PASSWORD` generovat přes `openssl rand -hex 32`, ne `-base64 32`** — jde do
   `compose.prod.yaml` přes interpolaci `${POSTGRES_PASSWORD}`, kde znak `$` z base64 abecedy
   Compose sám expanduje. `JWT_SECRET`/`EMAIL_HASH_PEPPER`/`EMAIL_ENC_KEY` naproti tomu jdou přes
   `env_file` (literálně) — tam base64 s `+`/`/`/`=` vadit nebude, `EMAIL_ENC_KEY` ale musí po
   dekódování vyjít na přesně 16/24/32 bajtů.
3. [x] **Sekvenční build** — ne jedno `up -d --build`, které staví backend (Gradle) i web
   (`npm ci` + `ng build`) paralelně a na malé instanci může spolu s Postgresem vyčerpat RAM.
   `GIT_SHA` je nepovinný, ale bez něj `/actuator/info` nese jen verzi bez commitu (`docs/
   vydani.md`, „Verzování a vydání"). `ops/deploy.sh` (viz `ops/README.md`) tenhle postup
   i ověření dělá automaticky pro vydané tagy; v týhle první fázi (repo ještě jen naklonované,
   žádný tag zatím nemusí sedět) je ruční varianta:
   ```bash
   export GIT_SHA=$(git rev-parse --short HEAD)
   docker compose -f compose.prod.yaml build backend
   docker compose -f compose.prod.yaml build web
   docker compose -f compose.prod.yaml up -d
   ```
   Ověřit: `curl http://<IP>/` (Angular index), `curl http://<IP>/graphql` (odpoví), v logu
   backendu (`docker compose -f compose.prod.yaml logs backend`) dokončený Liquibase bez chyb.
   Přihlášení v téhle fázi ověřit nejde — `cookie-secure: true` v produkčním profilu znamená, že
   se refresh cookie po obyčejném HTTP nenastaví.

   Ověřeno 2026-08-28: `/actuator/info` hlásí `version 0.3.0`,
   `commit 8130606` — přesně odpovídá tagu `v0.3.0`, tři kontejnery (`web`/`backend`/`postgres`)
   běží (`postgres` 5 dní, `backend`/`web` 3 hodiny od posledního nasazení).
4. [x] **DNS záznamy** na doméně `kvalitacena.cz` (u registrátora domény, ne u VPS) — nejdřív
   snížit TTL na 300 s a počkat, až doběhne starý, pak přepsat:
   - `A`/`AAAA` `kvalitacena.cz` → IP serveru (web, Caddy)
   - `api.kvalitacena.cz` je dnes CNAME na `kvalitacena.cz` (ne vlastní `A` záznam) — propíše se
     samo, není potřeba měnit zvlášť
   - **MX ani SPF neměnit** — e-mail zůstává u dosavadního poskytovatele domény, viz sekce 3
   - Ověřit `dig +short kvalitacena.cz` a `dig +short api.kvalitacena.cz` z jiného stroje, než
     appka i doména budou skutečně souhlasit s IP serveru

   Ověřeno 2026-08-28: `dig +short kvalitacena.cz` i `dig +short api.kvalitacena.cz` odpovídají
   `178.105.119.39`.
5. [x] Přepsat v `.env` `SITE_ADDRESS=https://kvalitacena.cz` a
   `API_ADDRESS=https://api.kvalitacena.cz`, `docker compose -f compose.prod.yaml up -d`
   (recreatne jen `web`). Ověřit, že Caddy dostal TLS certifikát (Let's Encrypt, automaticky) pro
   OBĚ domény — `https://kvalitacena.cz` i `https://api.kvalitacena.cz` musí být bez varování
   prohlížeče, včetně `https://api.kvalitacena.cz/actuator/health` → `{"status":"UP"}`.

   Ověřeno 2026-08-28: `curl https://kvalitacena.cz/` → 200 bez `-k`, `curl https://api.
   kvalitacena.cz/actuator/health` → `{"groups":[...],"status":"UP"}`, obojí přes platný
   certifikát (žádné varování/chyba TLS z curlu).

   **Nikdy `docker compose -f compose.prod.yaml down -v`** — v `compose.prod.yaml` nejsou žádné
   externí volumes, smazalo by to certifikáty i celou produkční databázi naráz. Opakované mazání
   `caddy-data` navíc vyčerpá limit Let's Encrypt na 5 identických certifikátů týdně.
6. [x] Nastavit cron zálohu — `ops/backup.sh` (`pg_dump` + archiv adresáře médií; cíl offsite
   úložiště z kroku 1 výš zůstává jen komentovaný návod v skriptu, doplnit po výběru
   poskytovatele) a **vyzkoušet obnovu** na čistou instanci, hotovo 2026-08-24 podle
   `ops/README.md`. Zkouška odhalila a opravila reálný bug: `compose.prod.yaml` nechávalo
   volume `kvalita-a-cena-media-prod` bez `name:` přepisu, Docker Compose ji tak automaticky
   prefixoval podle názvu adresáře repa, zatímco `ops/backup.sh` čte holé jméno bez prefixu —
   zálohy fotek tak byly od nasazení appky prázdné, i když skript hlásil úspěch. Opraveno
   pojmenováním volume napevno (commit `9a7b338`); po nasazení opravy je nutné
   `docker compose -f compose.prod.yaml up -d --force-recreate backend`, prosté `up -d`
   běžící kontejner na novou volume nepřepojí.

   **Druhý reálný bug, objevený 2026-08-28:** cron měl přesměrování do `/var/log/
   kvalitacena-backup.log`, ale `/var/log/` patří `root:syslog` — uživatel appky do něj nemůže
   zapisovat, takže `>>` selhalo dřív, než se skript vůbec spustil. Appka tak byla od nasazení
   cronu (2026-08-24) **5 dní bez jediné automatické zálohy**, aniž by o tom cron dal vědět (bez
   lokálního MTA se jeho chybová pošta jen tiše ztratí). Odhaleno až při ručním stahování zálohy
   na lokální disk — `/var/backups/kvalitacena` mělo poslední soubor z 23. 8. Opraveno změnou
   cesty logu na `/var/backups/kvalitacena/backup.log` (do adresáře, kam skript sám zapisuje
   zálohy, tam zapisovat může), příklad v `ops/README.md`/`ops/backup.sh` aktualizovaný. Ověřeno
   ručním spuštěním po opravě — log se zapsal, záloha proběhla.

   **Třetí reálný bug, objevený 2026-08-29:** stejná rodina jako druhý bug výš, jen o patro níž
   — první automatický běh lokálního `ops/pull-backup.sh` (cron ve 21:00) selhal na přihlášení:
   klíč `~/.ssh/id_ed25519` je chráněný heslem a odemčený jen v ssh-agentu desktopové klíčenky
   (GNOME keyring), která ho v okamžiku běhu cronu neodemkla (`sign_and_send_pubkey: signing
   failed ... agent refused operation` → `Permission denied (publickey)`). `rsync` pod `set -e`
   spadl dřív, než stihla proběhnout kontrola čerstvosti, takže ani ta se nevypsala — zůstal jen
   řádek chyby v `pull.log`, který nikdo nečte. Odhaleno až ručním dotazem, ne automatickým
   hlášením. Opraveno: `ops/pull-backup.sh` používá vyhrazený klíč bez hesla, na serveru
   omezený přes `rrsync` jen na čtení `/var/backups/kvalitacena`; kontrola čerstvosti přesunuta
   do `trap ... EXIT`, ať doběhne i při selhání dřívějšího kroku, a doplněna o desktopovou
   notifikaci (`notify-send`) při selhání nebo zálohy starší 2 dnů — viz `ops/README.md`,
   „Vyhrazený klíč pro pull-backup.sh" a „Hlášení selhání a zastaralé zálohy".
7. [x] **Odlišit prompt na serveru od lokálního** — hotovo 2026-09-07. Terminál přes ssh vypadal
   stejně jako lokální (obojí výchozí Ubuntu prompt), takže nebylo na první pohled poznat, kde
   příkaz doopravdy poběží — a tady jsou příkazy, které jinde nevadí a tady jsou nevratné (`down
   -v` v kroku 5 výš). `ops/prod-prompt.sh` (viz `ops/README.md`) dává promptu i titulku okna
   bílý štítek `PRODUKCE` na červeném pozadí; na server se kopíruje jako `~/.prod-prompt.sh`
   a sourcuje z konce `~/.bashrc` uživatele `kvalitacena`. Ověřeno: prompt červený, `ssh
   <server> 'echo ok'` i `scp` beze změny (skript se uplatní jen v interaktivním shellu, jinak
   by se rozbil cron záloh a `ops/pull-backup.sh`).

## 3. SMTP pro OTP e-maily — Gigaserver (rozhodnuto 2026-08-22)

Rozhodnutí: použít rovnou schránku `kontakt@kvalitacena.cz` (sekce 1) jako SMTP účet, ne
zřizovat dedikovaného poskytovatele (Resend/Postmark/SES). Dvě zjištění, která to udělala
snazší volbou pro betu než plánovaná registrace u samostatného poskytovatele:

- `application-prod.yml` má `spring.mail.properties.mail.smtp.starttls.enable: true` a
  `auth: true`, ale ne `ssl.enable` — to je přesně konfigurace pro **port 587**, ne pro
  SSL port 465 z údajů schránky. Shodou okolností je to zároveň jediný odchozí SMTP port,
  který **Hetzner neblokuje** (viz past v sekci 1) — 465 by z Hetzneru mlčky nefungoval, i
  kdyby se v kódu doplnilo `ssl.enable`.
- SPF na `kvalitacena.cz` už dnes obsahuje Gigaserver (`dig kvalitacena.cz TXT`:
  `v=spf1 mx a include:smtp-gw.gigaserver.cz ~all`) — **žádná změna DNS není potřeba.**

Cena za jednoduchost: horší doručitelnost ze sdílené IP webhostingu a žádné dodací logy jako
u dedikovaného poskytovatele. Přijatelné pro desítky osobně pozvaných testerů, ne pro veřejný
provoz — výměna je naplánovaná do „Před Fází 3" níž.

- [x] Doplnit do `.env` na serveru — ověřeno 2026-08-28, `SMTP_HOST=mail.gigaserver.cz` v `.env`
  na serveru (zbylé hodnoty jsou přihlašovací údaje, nekontrolovaly se z bezpečnostních důvodů):
  ```
  SMTP_HOST=mail.gigaserver.cz
  SMTP_PORT=587
  SMTP_USERNAME=kontakt@kvalitacena.cz
  SMTP_PASSWORD=<heslo schránky, viz sekce 1>
  SMTP_FROM=KvalitaACena <kontakt@kvalitacena.cz>
  ```
- [x] Doplnit `NOMINATIM_USER_AGENT` do `.env` s reálným kontaktem (`kontakt@kvalitacena.cz`) —
  vyžaduje to usage policy OpenStreetMap Nominatim, jinak riziko zablokování IP serveru. Ověřeno
  2026-08-28: `.env` má `NOMINATIM_USER_AGENT="KvalitaACena/0.1 (kontakt@kvalitacena.cz)"`.
- [ ] Doplnit `OVERPASS_USER_AGENT` do `.env` (stejný tvar a stejný důvod jako
  `NOMINATIM_USER_AGENT` — Overpass má vlastní usage policy s týmž požadavkem na
  identifikovatelný kontakt). Volitelně `OVERPASS_BASE_URL`, až veřejná instance přestane
  stačit; kdyby zlobila, `app.external.overpass.enabled: false` je kill switch bez redeploye
  a nabídka obchodů z OSM se prostě přestane zobrazovat.
- [x] Restartovat appku (`docker compose -f compose.prod.yaml up -d`), ověřit doručení testovacím
  přihlášením na **externí** schránku (Gmail apod., ne `@kvalitacena.cz` — zbytečná komplikace
  při DMARC/loop detekci), a že zpráva skončí v doručené poště, ne ve spamu. Potvrzeno uživatelem
  2026-08-28: OTP e-mail došel, neskončil ve spamu.

**Past pro budoucí výměnu poskytovatele (Před Fází 3, ne teď):** nový `include:` se musí přidat
do STÁVAJÍCÍHO SPF TXT záznamu, ne vložit jako druhý. Dva SPF záznamy na jednom jménu = trvalá
chyba SPF vyhodnocení = neprojde žádná pošta, včetně OTP a včetně `kontakt@`. DMARC při té
příležitosti nastavit zpočátku na `p=none`, ne rovnou `p=reject`.

**Nouzová berlička, když se ověření domény u SMTP protáhne:** appka bez fungujícího SMTP
nenastartuje ani nepustí dovnitř nikoho (viz úvodní „Pořadí" výš) — `APP_AUTH_OTP_MAIL_ENABLED
=false` v `.env` (zakomentované v `.env.example`) přepne na `ConsoleOtpMailSender`, kód se místo
e-mailu vypíše do logu backendu. Neposílá se klientovi, takže to není bezpečnostní díra, jen
provozní berlička — **vrátit zpátky na `true` (smazat/zakomentovat proměnnou) dřív, než appku
uvidí kdokoli další**, jinak testeři nedostanou kód a budou ho čekat marně.

## 4. Než pozvat první lidi (uzavřená beta) — kód hotový, zbývá jen zapnout

`frontend/public/robots.txt` (zákaz indexace) a `backend/.../application-beta.yml` (prahy
důvěry na 0/0/1 pro OSOBNĚ pozvané lidi) jsou v repu hotové. Zbývá:

- [x] V `.env` na serveru nastavit `SPRING_PROFILES_ACTIVE=prod,beta` (viz `.env.example`) a
  restartovat (`docker compose -f compose.prod.yaml up -d`) — profil `beta` se dá kdykoli
  vypnout zpět na `prod` bez editace kódu. Ověřeno 2026-08-28: `.env` na serveru má
  `SPRING_PROFILES_ACTIVE=prod,beta`.
- [ ] **Po nasazení vlastního prahu zboží z účtenek** (`app.receipt.item-confirmations`, v betě 0)
  jednorázově zveřejnit zboží z účtenek založené ještě podle starého prahu — nový se uplatní jen
  na nově založené a na stávající až při další zapsané ceně. Agregáty cen na stavu zboží
  nezávisí, přepočet není potřeba:
  ```bash
  docker compose -f compose.prod.yaml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d kvalitaacena' <<'SQL'
  SELECT count(*) FROM core.product WHERE created_via = 'RECEIPT' AND status = 'DRAFT' AND hidden_at IS NULL;
  UPDATE core.product SET status = 'ACTIVE' WHERE created_via = 'RECEIPT' AND status = 'DRAFT' AND hidden_at IS NULL;
  SQL
  ```
  Spuštěno 2026-11-06: `count 0`, `UPDATE 0` — zboží z účtenek ve stavu `DRAFT` na serveru
  nebylo.
  Po vypuštění profilu `beta` (Fáze 3) se nic nevrací — zveřejněné zboží zůstává veřejné,
  práh 3 platí pro nově založené.
- [x] **Přihlásit se poprvé** (vlastním externím e-mailem, JIT registrace při první OTP
  verifikaci) a **označit sebe (a případně dalšího důvěryhodného člověka) jako moderátora** —
  nástroj pro přezkum nahlášených záznamů (`docs/reputace.md`, „Moderace", T4) je hotový, ale
  appka nemá UI na jmenování, jen ruční SQL na serveru. Potvrzeno uživatelem 2026-08-28.
  **Past:** `public_handle` v DB je
  jazykově neutrální kanonický klíč (`blue-stork-4271`), zatímco appka v `/moderation` i profilu
  zobrazuje lokalizovanou podobu („Modrý čáp #4271") — opsaný handle z obrazovky do `UPDATE`
  zaktualizuje 0 řádků. Nejdřív zjistit skutečnou hodnotu:
  ```sql
  SELECT id, public_handle, created_at FROM auth.app_user ORDER BY created_at;
  UPDATE auth.app_user SET is_moderator = true WHERE public_handle = '<kanonický handle výš>';
  ```
  Odhlašovat se po `UPDATE` není potřeba — appka čte `is_moderator` z DB přes minutovou cache,
  stačí počkat a stránku obnovit. Bez aspoň jednoho moderátora nemá nahlášený obsah (fotky,
  zboží, obchody) kdo přezkoumat — udělat PŘED pozváním prvních lidí, ne až po prvním nahlášení.
- [x] **Založit pár obchodů a zboží ve svém okolí** — katalog se záměrně nepředvyplňuje (viz
  níž), ale úplně prázdná appka prvního testera spolehlivě odradí. S profilem `beta` (prahy
  0/0/1) jsou vlastní záznamy vidět hned, bez čekání na potvrzení. Potvrzeno uživatelem
  2026-08-28.
- [x] **Vyřešit, jak testeři dostanou instalační APK** — appka zatím nemá kde ho nabídnout ke
  stažení (stránka „O aplikaci" na webu žádný odkaz nemá, Caddy servíruje jen statický Angular
  build). Do doby, než je hotové vydání na Play (`docs/vydani.md`), poslat APK přílohou/přes
  úložiště, nebo použít Play internal testing s opt-in odkazem, pokud už existuje. Potvrzeno
  uživatelem 2026-08-28.
- **Číselník kategorií zboží byl bez seedu úplně prázdný** — objevilo se to při prvním ručním
  testu 2026-08-19: `CreateProductInput.categoryId` je v GraphQL schématu povinné (`ID!`) a
  žádná `createCategory` mutace neexistuje (kategorie je fixní číselník, ne uživatelský obsah
  jako zboží/obchod), takže appka bez seedu nešla reálně použít — nedalo se založit jediné
  zboží. Opraveno migrací `backend/.../db/changelog/2026-08-19/01-category-seed.yaml` (startovní
  sada 24 kategorií), následně `2026-08-20/01-category-tree.yaml` ji rozšířila na plný strom pro
  běžný supermarket (~106 kategorií, šest kořenů, přeložený do sk/en/pl/de —
  `docs/lokalizace.md`, „Kategorie"). Obě proběhnou automaticky s dalším nasazením, žádný ruční
  krok navíc netřeba. Další rozšíření číselníku zůstává budoucí práce (`docs/rozvoj.md`) —
  hledání a filtr podle kategorie mezitím přibyly (tamtéž).
- **Katalog obchodů (konkrétní provozovny) se záměrně nepředvyplňuje** — zvažovalo se ruční
  přepsání poboček velkých řetězců (COOP, Penny) i hromadný import z OpenStreetMap, ale u
  objemu, o který by reálně šlo (tisíce poboček napříč velkými řetězci), obojí naráží na
  stejné riziko z druhé strany: scraping webů řetězců je právně nejistý kvůli sui generis
  právu k databázi (směrnice 96/9/ES) a hromadný import z OSM/Overpass do `core.store` by byl
  „substantial part" cizí ODbL databáze zkopírované do appčiných vlastních, uzavřených dat —
  přesně to, čemu měl rozestup `core`/`osm` v `docs/datovy-model.md` zabránit, jen z opačné
  strany než scraping. Katalog provozoven roste organicky s uživateli, jak appka byla
  navržená; studený start řeší dočasně snížené prahy důvěry (`application-beta.yml`), ne
  předpřipravená data. Jediná cesta ke skutečně velkému pokrytí konkrétních poboček by bylo
  naostro postavit `osm.*` schéma se sync jobem (čtení spojené s `core.*` až za běhu, stejný
  princip jako appka má pro Open Food Facts) — samostatná vícedenní architektonická práce, ne
  krok téhle bety.

  **Od 2026-09 to neznamená, že appka o OSM neví.** Zakázaný zůstává **hromadný** import;
  `nearbyOsmStores` (Overpass) je něco jiného: nabídne hrst provozoven kolem jednoho bodu,
  uživatel si z ní jednu vybere a tou si předvyplní formulář. Jeden záznam na jedno lidské
  potvrzení, stropy okruhu i počtu v konfiguraci (`app.external.overpass.max-radius-km`,
  `max-results`), žádná perzistence odpovědi a značka původu `data_origin = 'OSM_DERIVED'`
  u uloženého obchodu. Odůvodnění hranice je v `docs/datovy-model.md`, pravidlo 1. Studený
  start to neřeší předpřipravenými daty — jen prvnímu uživateli v lokalitě ušetří ruční
  přepisování adresy.

  Tohle se **netýká** číselníku samotných **řetězců** (`core.retail_chain`) pro našeptávání
  při zakládání obchodu — seznam necelých 300 značek ze 7 zemí (`docs/retezce.md`, plní se sám při startu serveru) není
  import poboček ani databáze ve smyslu směrnice 96/9/ES: jednotlivý název značky není chráněný
  (chráněná je databáze, ne fakt), pár set řádků sebraných z mnoha zdrojů není podstatná část ničí databáze a užití
  názvu k označení reálné provozovny je nominativní užití (čl. 14 nařízení o OZ EU). Ověřeno
  proti [Name Suggestion Index](https://github.com/osmlab/name-suggestion-index) (kanonické
  názvy značek pro OSM, licence BSD-3-Clause, ne ODbL) — loga se nepřebírají, jen textové
  názvy.
- [x] **Kanál zpětné vazby** — appka dřív neměla žádný způsob, jak od testerů dostat hlášení,
  jen `mailto:kontakt@kvalitacena.cz` na „O aplikaci" (schránka je od 2026-08-22 zřízená,
  sekce 1 výš — pořád nutná jako záložní kanál pro GDPR žádosti, in-app formulář ji nenahrazuje).
  In-app zpětná vazba na webu i Androidu je hotová — od 2026-12 jako soukromá vlákna jen pro
  přihlášené (`docs/datovy-model.md`, „Zpětná vazba"), správce odpovídá na `/admin/feedback`.
  K zapnutí zbývá jen krok „Zpětná vazba jako vlákna" v sekci „Zbývá" výš.
- [ ] **Před veřejnou betou** (veřejné spuštění): vrátit `SPRING_PROFILES_ACTIVE` zpět na jen
  `prod` a `frontend/public/robots.txt` buď smazat, nebo povolit indexaci (`Disallow:`
  prázdné) — jinak appka po zveřejnění zůstane neviditelná pro vyhledávače a prahy důvěry
  0/0/1 by fungovaly i pro veřejnost, ne jen pozvané lidi.
- [ ] **Před veřejnou betou: vyměnit SMTP Gigaserveru za dedikovaného poskytovatele**
  (Resend/Postmark/SES/Mailgun, sekce 3) — sdílená IP webhostingu stačí na desítky osobně
  pozvaných testerů, ne na veřejný provoz s neznámým objemem a bez kontroly nad doručitelností.
  Tehdy teprve přijde na řadu ověření odesílací domény u nového poskytovatele a sloučení jeho
  `include:` do stávajícího SPF záznamu (past popsaná v sekci 3 výš).
- [x] **Posílit obranu formuláře zpětné vazby proti spamu** — hotovo 2026-09-01, od 2026-12
  nahrazeno vlákny jen pro přihlášené (viz sekce „Zbývá" výš).
- [ ] **Sledovat po spuštění bety, kolik bezkódového zboží uvízne v DRAFTu.** Anonymní zápisy
  se od teď do prahu potvrzení (`app.catalog.draft-confirmations`, výchozí 3) nepočítají vůbec
  (`docs/reputace.md`, „Reputační skóre — čítače s exponenciálním útlumem") — DRAFT odemyká
  jen shoda tří registrovaných lidí. Pokud u studeného startu zůstane bezkódové zboží v DRAFTu
  (a tedy v otevřeném hledání neviditelné ostatním) příliš dlouho, zvážit snížení prahu na 2.

### Worker účtenek (domácí PC)

Účtenky (`docs/ai.md`, „Účtenky") čte pull worker `tools/uctenky/worker.py` na PC
provozovatele — na serveru se nic dalšího nespouští, appka bez běžícího workeru funguje,
účtenky jen čekají ve frontě. Postup:

1. Na PC: `ollama pull glm-ocr:bf16`.
2. Vydat strojový token (`tools/uctenky/README.md`, „Token") — token vzniká na PC, na server
   jde jen jeho SHA-256 přes `docker compose -f compose.prod.yaml exec -T postgres …`.
3. Spouštět `KC_API_URL=https://api.kvalitacena.cz KC_WORKER_TOKEN=kcw_… python3
   tools/uctenky/worker.py` (smyčka), nebo `--once` ze systemd timeru.
4. Volitelně `ARCHIVE_DIR` pro obrázky se souhlasem s archivací (mimo git, mimo cloud).
   Čitelné názvy řádků dočišťuje a kategorii s jednotkou nového zboží navrhuje jeden model,
   `qwen2.5:14b-instruct` (`ollama pull qwen2.5:14b-instruct`). Bez něj spouštět s
   `--pretty-model '' --classify-model ''`: názvy zůstanou ze slovníku a pravidel a formulář
   bude bez návrhu modelu.
   Volitelně párování označení provozovatelem: `tools/uctenky/run-curate.sh`, s vlastním
   tokenem se scope `LABEL_CURATOR` v `KC_CURATOR_TOKEN` (`tools/uctenky/README.md`,
   „Kurátorství").
5. Volitelně `RECEIPT_NOTIFY_EMAIL=<adresa>` v `.env` na serveru a restart backendu
   (`docker compose -f compose.prod.yaml up -d --force-recreate backend`) — e-mail, když do
   prázdné fronty dorazí účtenka, a denně v 8:00, dokud fronta není prázdná (`docs/ai.md`,
   „Účtenky", `notify-*`). Jde přes stejné SMTP jako OTP.

Obrázky účtenek leží ve stejné volume jako fotky (`kvalita-a-cena-media-prod`, podadresář
`receipts/`) a denní job je po 30 dnech od zpracování maže — záloha volume je tedy pokrývá jen
krátce, což je záměr (`docs/soukromi.md`, „Účtenky"). Upload účtenky je až 40 MB na request
(`spring.servlet.multipart.max-request-size`); Caddy velikost těla neomezuje.

### Agent nálezů ke zboží (VPS)

Volitelné — bez agenta moderátor zakládá upozornění ručně (`docs/upozorneni.md`). Postup
v `tools/upozorneni/README.md`, „Instalace na VPS":

1. Vydat token se scope `NOTICE_AGENT` (INSERT otisku do `auth.api_token`).
2. `/etc/kvalitacena/notice-agent.env` s právy 600 (šablona
   `tools/upozorneni/notice-agent.env.example`): `KC_NOTICE_TOKEN`, `KC_LLM_PROFILE`,
   `DEEPSEEK_API_KEY` (případně záložní klíče).
3. `docker compose -f compose.prod.yaml --profile jobs build notice-agent` a suchý běh
   `docker compose -f compose.prod.yaml --profile jobs run --rm notice-agent --dry-run`.
4. systemd timer `ops/systemd/kvalitacena-notice-agent.timer` (tik po 15 min, agent s `--scheduled`
   začne jednou denně v okně mimo špičku — `KC_OFFPEAK_*`),
   log v journald (`journalctl -u kvalitacena-notice-agent`). Fronta ke schválení:
   `/moderation` → „Upozornění".

### Agent akčních letáků (VPS)

Volitelné — bez agenta zůstanou ručně nahrané letáky ve frontě `QUEUED` (`docs/letaky.md`).
Postup v `tools/letaky/README.md`, „Instalace na VPS":

1. Vydat token se scope `LEAFLET_AGENT` (INSERT otisku do `auth.api_token`).
2. `/etc/kvalitacena/leaflet-agent.env` s právy 600 (šablona
   `tools/letaky/leaflet-agent.env.example`): `KC_LEAFLET_TOKEN`, `KC_LLM_PROFILE`,
   `DEEPSEEK_API_KEY`.
3. `docker compose -f compose.prod.yaml --profile jobs build leaflet-agent`.
4. systemd timer `ops/systemd/kvalitacena-leaflet-agent.timer` (tik po 30 min, mimo okno
   levného provozu agent hned skončí), log v journald (`journalctl -u kvalitacena-leaflet-agent`).
   Zdroje nastaví admin na webu (`/admin/leaflet-sources`), fronta ke schválení je
   `/moderation` → „Letáky".

Upload PDF letáku je až 30 MB na soubor (`spring.servlet.multipart.max-file-size` 32 MB).

### Protokol bety — koho pozvat a co s nálezy

Profil `beta` (prahy 0/0/1, zboží z účtenek se zveřejňuje hned — `app.receipt.item-confirmations`
= 0) dává smysl jen pro OSOBNĚ pozvané lidi, ne pro veřejnou výzvu —
s cizími lidmi bez vztahu k appce by studený start dopadl stejně jako bez sníženého prahu,
jen s hůř diagnostikovatelnými nálezy. Doporučený postup:

1. Pozvat osobně (zprávou/e-mailem s odkazem), ne veřejným příspěvkem — desítky lidí, ne
   stovky, ať zůstane kapacita moderace i na zpětnou vazbu zvládnutelná (`docs/reputace.md`,
   „Otevřená rizika").
2. Každému dát stejný minimální scénář, ať appka projde celý tok, ne jen náhodné klikání:
   přihlásit se (OTP), najít zboží podle jména i skenem, zapsat cenu z mobilu i z webu,
   založit chybějící obchod, nahrát fotku, zkusit `/feedback` schválně (i s prázdnou zprávou).
3. Ozvat se každému znovu přibližně jednou týdně — ne čekat, až se sami ozvou. Zpětná vazba
   z formuláře (`/moderation`, záložka „Zpětná vazba") je jeden zdroj, přímá zpráva testerovi
   „jak to jde" druhý — appka první beta test (19. 8. 2026, prázdný číselník kategorií, viz
   výš) našla ručním klikáním, ne čekáním na formulář, který tou dobou ještě neexistoval.
4. Nálezy, které nejsou jen jednotlivé hlášení k vyřízení, ale mění, co appka ještě
   potřebuje (jako prázdný číselník kategorií), zapisovat rovnou sem, do sekce „Zbývá" nebo
   jako novou položku stejným stylem jako existující — ne nechat je zapadnout v chatu/paměti.

### Provozní přehled bez analytiky

Appka nemá (a mít nesmí, `docs/soukromi.md`) žádnou analytiku — signál „appka se používá/
appka se nepoužívá" jde jen přímým dotazem do databáze. `dev/beta-report.sql` je sada
dotazů pro rychlou kontrolu při běžícím testu (kolik lidí zapsalo cenu za posledních 7 dní,
kolik zboží/obchodů visí v `DRAFT` déle než pár dní, kolik nahlášení a kolik zpětné vazby
čeká na vyřízení):

```bash
docker compose -f compose.prod.yaml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d kvalitaacena' < dev/beta-report.sql
```

(role `postgres` v produkci neexistuje — `compose.prod.yaml` nastavuje `POSTGRES_USER` z `.env`.
Proměnná ale existuje jen UVNITŘ kontejneru: `docker compose` si `.env` načte pro sebe, do shellu
na serveru ji neexportuje. Proto `sh -c` s jednoduchými uvozovkami, ať `$POSTGRES_USER` rozbalí
shell v kontejneru — `psql -U "$POSTGRES_USER"` přímo by dostal prázdné jméno a spadl na
`role "root" does not exist`;
bez `-f compose.prod.yaml` by `docker compose` na serveru sáhl na dev `compose.yaml`, který tam
ani neběží.)

---

Až bude hotovo, tenhle dokument buď smazat, nebo přesunout obsah (co bylo skutečně zvoleno —
poskytovatel, region serveru) do `docs/vydani.md` jako trvalý záznam rozhodnutí, stejně jako
tam je zapsaný postup pro podpisový klíč mobilní appky.
