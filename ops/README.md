# Provozní skripty

Praktický protějšek k `docs/nasazeni.md` (checklist) — tady je to, co se má skutečně spustit.

## `deploy.sh`

Nasazení vydané verze na server: `./ops/deploy.sh <verze>` (např. `./ops/deploy.sh 0.3.0`).
Aktualizuje repo na tag `vX.Y.Z` (musí už existovat — vzniká při vydání, `docs/vydani.md`,
„Postup vydání"), sekvenčně sestaví backend a web (`docs/nasazeni.md`, „Sekvenční build" — ne
najednou, na malé instanci riziko OOM), appku spustí a ověří: kontejnery běží, backend nastartoval
bez chyby v logu, a pokud je v `.env` už nastavená skutečná doména (ne výchozí `*.localhost`),
i zvenčí — `/actuator/health` je `UP` a `/actuator/info` hlásí přesně tuhle verzi a commit.
Zastaví se (bez checkoutu) na necommitnutých změnách v repu na serveru — tam se ručně needituje,
takže by to byla rozdělaná práce, ne úmyslný stav.

**Záloha před migrací.** Po sestavení a těsně před `up -d` skript sám spustí `backup.sh`.
Liquibase migrace proběhnou až při startu nového backendu, takže je to poslední okamžik, kdy
databáze odpovídá starému kódu — a denní záloha z 3:00 může být v tu chvíli 23 hodin stará.
Selže-li záloha, nasazení se zastaví a staré kontejnery běží dál. `SKIP_BACKUP=1` ji vynechá
(jen když záloha sama nejde udělat a nasazení tu chybu opravuje); `rollback.sh` pak nemá
z čeho vrátit databázi.

**Verze image.** `compose.prod.yaml` pojmenovává image `kvalitacena-backend`/`kvalitacena-web`
bez tagu (`:latest`); skript je po sestavení označí i číslem verze (`kvalitacena-backend:0.13.6`)
a nechává tři nejnovější (`KEEP_IMAGE_VERSIONS`), aktuální a předchozí vždy. Co bylo nasazené
předtím a která záloha vznikla před migrací, zapisuje do `$BACKUP_ROOT/deploy-state.env` —
odtud čte `rollback.sh`. Při selhaném ověření skript vypíše hotový příkaz k návratu.

**Agenti.** Po ověřené appce skript sestaví a ověří agenty (`notice-agent`, `leaflet-agent`), kteří
mají na serveru `/etc/kvalitacena/<agent>.env`; ostatní přeskočí. Kontrola spustí
`agent.py --check`: závislosti v image, klíč modelu a API appky s tokenem agenta. Model nevolá,
takže nic nestojí, ale neplatný klíč modelu proto nepozná. Neběžící timer jen ohlásí. Když agent
selže, server a web běží dál a skript skončí chybou bez návodu k návratu. Image agentů se číslují
stejně jako backend a web a `rollback.sh` je vrací s nimi. První instalace agenta (token, env
soubor, timer) zůstává ruční, viz `tools/upozorneni/README.md` a `tools/letaky/README.md`.

**Skript se po checkoutu spustí znovu ze souboru nového tagu.** Spouští se totiž z checkoutu
předchozí verze — bez přespuštění by nasazení verze N řídil skript z N−1 a oprava nasazovacího
postupu by se projevila až o vydání později.

Po sestavení smaže build cache Dockeru starší než týden (`docker builder prune --filter
until=168h`). Docker ji sám neuklízí a s každým nasazením roste — 2026-10 jí na serveru bylo
21,6 GB, zatímco images měly 1,4 GB a volumes 74 MB. Nečekaný nárůst obsazeného disku se
kontroluje přes `docker system df`.

Spustit z checkoutu repa na serveru:

```bash
./ops/deploy.sh 0.3.0
```

## `rollback.sh`

Návrat na dříve nasazenou verzi. Nic nestaví — přehodí `:latest` na image, které `deploy.sh`
tehdy označil číslem verze, a appku restartuje (desítky sekund, ne minuty buildu).

```bash
./ops/rollback.sh --list                 # co je nasazené a kam se dá vrátit
./ops/rollback.sh 0.13.5                 # jen kód, databáze zůstane, jak je
./ops/rollback.sh 0.13.5 --restore-db    # + databáze a média ze zálohy před nasazením
./ops/rollback.sh 0.13.5 --restore-db --backup 2026-11-16-0300   # konkrétní záloha
```

Před čímkoli se zeptá na potvrzení opsáním čísla verze (`--yes` ho přeskočí).

**Kdy stačí kód a kdy `--restore-db`:**

- Nasazení bez migrace, nebo s migrací, která jen přidává (nový sloupec/tabulka, o kterých
  starý kód neví): stačí kód. Liquibase starší verze neznámé changesety v `databasechangelog`
  ignoruje. O žádná data se nepřijde.
- Migrace, po které starý kód nenastartuje (Hibernate `validate` spadne na přejmenovaném nebo
  smazaném sloupci) nebo by psal špatně: `--restore-db`. Databáze se smaže a obnoví ze zálohy,
  kterou `deploy.sh` udělal před migrací, média stejně. **Všechno zapsané od nasazení zmizí** —
  skript proto před obnovou udělá ještě jednu zálohu aktuálního stavu, ze které jde zápisy
  z mezidobí ručně dohledat. Ta běží se `SKIP_RETENTION=1` (bez úklidu starých záloh) — retence
  by jinak mohla smazat právě zálohu, ze které se obnovuje (nejstarší kopii při plném stropu
  `RETENTION_COPIES`). Před `DROP DATABASE` skript existenci obnovované zálohy ověří ještě
  jednou.

Bez `--backup` vezme `--restore-db` jen zálohu z posledního nasazení, a jen pokud patří k verzi,
na kterou se vrací; jinou (starší denní) je potřeba jmenovat výslovně časovou značkou z názvu
souboru. Po návratu se záloha ze stavu vyřadí, ať ji další návrat nepoužije omylem.

**Repo zůstává na tagu novější verze** — skript ho nepřepíná (`compose.prod.yaml` starého tagu
nemusí pojmenované image znát). `deploy.sh` si příště dosavadní verzi přečte ze stavového
souboru, ne z repa.

**První nasazení tímhle postupem** (vydání následující po 0.13.6): na serveru ještě běží starý
`deploy.sh`, který se sám nepřespustí. Aby záloha a verze image fungovaly hned, přepnout repo
ručně a teprve pak nasadit: `git fetch origin --tags && git checkout vX.Y.Z && ./ops/deploy.sh
X.Y.Z`. Běžící image (ještě pod starým jménem) skript uschová pod číslem dosavadní verze, takže
se dá couvnout i z tohohle prvního nasazení.

### Zkouška nasazení nanečisto

Celý cyklus nasazení → návrat jde vyzkoušet na vývojovém PC bez dotyku produkce i vývojové
databáze — takhle byl skript ověřen (2026-11-16). V čistém klonu repa (`deploy.sh` vyžaduje
čistý pracovní strom a existující tagy) založit `.env` s vlastním jménem projektu a přiložit
druhý compose soubor s jinými porty a jménem volume médií:

```bash
# .env v klonu (vedle hodnot z .env.example; SITE_ADDRESS/API_ADDRESS nechat na *.localhost)
COMPOSE_PROJECT_NAME=kctest
COMPOSE_OVERRIDE_FILE=/cesta/override.yaml
BACKUP_ROOT=/cesta/backups
MEDIA_VOLUME=kctest-media
```

```yaml
# override.yaml
services:
  postgres:
    ports: !override ['127.0.0.1:15432:5432']
  web:
    ports: !override ['127.0.0.1:18080:80']
volumes:
  kvalita-a-cena-media-prod:
    name: kctest-media
```

`COMPOSE_OVERRIDE_FILE` čtou všechny tři skripty (`deploy.sh`, `rollback.sh`, `backup.sh`); na
produkci se nenastavuje. Úklid: `docker compose -p kctest down -v` a `docker volume rm kctest-media`.

## `prod-prompt.sh`

Prompt serveru s bílým štítkem `PRODUKCE` na červeném pozadí, ať v terminálu nejde zaměnit
relace na produkci s lokálním PC (lokální Ubuntu prompt je zelený `user@host` + modrá cesta,
přes ssh vypadal server dřív stejně). Stejný štítek jde i do titulku okna/záložky. Na rozdíl
od ostatních skriptů tady se **sourcuje**, nespouští — proto nemá `+x` ani `set -euo pipefail`
(v interaktivním shellu by `set -e` zavřel okno při každém neúspěšném příkazu).

Instalace, jednorázově:

```bash
scp ops/prod-prompt.sh kvalitacena@<server>:~/.prod-prompt.sh
ssh kvalitacena@<server>
printf '\n# Prompt produkčního serveru (zdroj: ops/prod-prompt.sh v repu)\n[ -f ~/.prod-prompt.sh ] && . ~/.prod-prompt.sh\n' >> ~/.bashrc
```

**Na KONEC `~/.bashrc`** — výchozí Ubuntu blok si `PS1` nastavuje sám, takže dřívější řádek by
přepsal zpátky.

**Proč se soubor kopíruje a nesourcuje rovnou z checkoutu repa na serveru**: `deploy.sh` dělá
`git checkout vX.Y.Z`, takže repo na serveru stojí na vydaném tagu — nový soubor by se tam
objevil až s příštím vydáním a při každém nasazení by se měnil pod běžící relací. Kopie
v domovském adresáři je na vydání nezávislá; zdroj pravdy zůstává tenhle soubor v repu, po
jeho úpravě se `scp` zopakuje.

Prompt se uplatní jen v interaktivním shellu (`case $- in *i*`), aby se nerozbil neinteraktivní
výstup, na kterém stojí cron zálohy a `pull-backup.sh` (`rsync` přes ssh).

## `backup.sh`

Zálohuje databázi (`pg_dump`) a adresář médií (Docker volume `kvalita-a-cena-media-prod`) do
`/var/backups/kvalitacena` (přepiš proměnnou `BACKUP_ROOT`, pokud má být jinde). Offsite kopii
řeší jiný skript, ne tenhle — `docs/nasazeni.md` rozhodlo 2026-08-29 pro lokální PC/NAS místo
placeného cloudu, viz `pull-backup.sh` níž. Nahrání do cloudu (Backblaze B2 apod.) zůstává v
`backup.sh` jen jako komentovaný návod na konci, pro případ, že by se rozhodnutí někdy změnilo.

Cron (na serveru, jako uživatel s právem na `docker compose`):

```bash
crontab -e
# 0 3 * * * /home/<user>/kvalita-cena/ops/backup.sh >> /var/backups/kvalitacena/backup.log 2>&1
```

**Log nikdy do `/var/log/`** — ten patří `root:syslog`, běžný uživatel do něj nemůže zapisovat.
Přesměrování tam pak selže dřív, než se skript vůbec spustí, a cron to nijak nenahlásí (bez
lokálního MTA se chybová pošta cronu jen tiše ztratí) — v produkci to takhle 5 dní běželo bez
jediné automatické zálohy, než si toho někdo všiml (2026-08-28). Log místo toho patří do
`BACKUP_ROOT` výš, kam skript sám zapisuje zálohy, takže tam zapisovat může i cron.

## Retence a úklid

Obě skripty (`backup.sh`, `pull-backup.sh`) sdílejí `lib-retention.sh` — funkce pro rotaci logu
a mazání starých záloh. Timestamp je vždy z NÁZVU souboru (`date +%F-%H%M`), ne z `mtime` —
název je to, co skript sám vygeneroval, na rozdíl od `mtime` ho nezmění rsync ani ruční kopie.

**Na serveru** (`backup.sh`) — dvojí strop, ať retence nezávisí jen na tom, kdy skript zrovna
běžel:
- `RETENTION_DAYS` (výchozí 14) — časová retence, jak bylo od začátku.
- `RETENTION_COPIES` (výchozí 14) — strop na POČET kopií; chrání proti tomu, že skript spuštěný
  ručně vícekrát za den časová retence ještě netkne.
- `MIN_FREE_MB` (výchozí 2048) — než se cokoli zapíše, skript zkontroluje volné místo na disku
  s `BACKUP_ROOT` a při nedostatku skončí chybou BEZ zápisu. Radši žádná nová záloha než zaplněný
  disk, který shodí i běžící appku.
- Při jakémkoli selhání běhu (pád `pg_dump`/`tar`) skript smaže rozdělané soubory tohohle běhu
  (`trap ... ERR`) — jinak by po restartu zůstal useknutý `.gz`, který vypadá jako platná záloha.
- `SKIP_RETENTION=1` vynechá oba úklidové kroky (stáří i počet) — jen pro pojistnou zálohu
  z `rollback.sh`, cron ho nenastavuje.
- `backup.log` se rotuje in-place (`rotate_log`, limit 512 kB / 2000 řádků) — bez toho by byl
  jediná věc v `BACKUP_ROOT`, která roste bez stropu.

**Na lokálu** (`pull-backup.sh`) — GFS (grandfather-father-son), ne prostá časová retence: lokál
má držet dlouhou historii, ne jen posledních pár dní.
- `RETENTION_DAILY_DAYS` (30) — v tomhle okně nechá nejnovější zálohu z KAŽDÉHO DNE.
- `RETENTION_WEEKLY_DAYS` (180) — starší, ale v tomhle okně nechá nejnovější z KAŽDÉHO TÝDNE.
- `RETENTION_MONTHLY_DAYS` (730) — starší, ale v tomhle okně nechá nejnovější z KAŽDÉHO MĚSÍCE.
  Nad 730 dní nezůstane nic.
- Množina timestampů k ponechání se počítá jen z `db-*.sql.gz` a stejná množina se pak uplatní
  i na `media-*.tar.gz` — jinak by mohla zbýt databáze bez odpovídajících fotek nebo naopak.
- Po každém stažení skript porovná stáří nejnovější stažené zálohy a při víc než 2 dnech vypíše
  `VAROVÁNÍ` do logu i na stdout — bez lokálního MTA se chybová pošta cronu jen tiše ztratí
  (přesně tohle se stalo na serveru 2026-08-28, viz `docs/nasazeni.md`).
- `pull.log` se rotuje stejně jako `backup.log` na serveru.

**Zkouška nasucho**: `PRUNE_DRY_RUN=1` před voláním skriptu vypíše, co by se smazalo, ale nic
nesmaže — použít při první změně proměnných výš, než se necha běžet naostro.

**Nevyřešené do budoucna**: média se zálohují jako PLNÝ `tar` každý den, ne inkrementálně. Dokud
jsou fotky v jednotkách kB, je to jedno; až naroste katalog fotek na jednotky GB, i s cílem
14 kopií na serveru to bude desítky GB — v tu chvíli buď snížit `RETENTION_COPIES`/
`RETENTION_DAYS`, nebo přejít na inkrementální zálohu (rsync s hardlinky, nebo `restic`/`borg`).

## `pull-backup.sh`

Stáhne zálohy ze serveru (výš) na lokální stroj do `backup/` (gitignored) — mezikrok, dokud appka
nemá vlastní offsite úložiště (`docs/nasazeni.md`, „Vybrat cíl pro offsite zálohu"). Odsud si
uživatel zálohy dál kopíruje ručně na externí disk a NAS.

Cron na LOKÁLNÍM stroji (ne na serveru):

```bash
crontab -e
# 0 21 * * * /home/<user>/kvalita-cena/ops/pull-backup.sh >> /home/<user>/kvalita-cena/backup/pull.log 2>&1
```

Čas voleno večer, ne ráno po serverové záloze (3:00 UTC) — u desktopu je běžnější, že bývá
zapnutý večer, ne brzy ráno.

### Vyhrazený klíč pro `pull-backup.sh`

Skript používá vlastní SSH klíč **bez hesla** (`~/.ssh/id_ed25519_kvalitacena_backup`,
přepisitelné `BACKUP_SSH_KEY`) — cron ho nemusí odemykat přes ssh-agent ani desktopovou
klíčenku. Dřívější varianta (sdílený klíč z `~/.ssh/config`, chráněný heslem v GNOME/KDE
keyringu) selhala hned při prvním automatickém běhu (2026-08-29): klíčenka klíč neodemkla
(`sign_and_send_pubkey: ... agent refused operation` → `Permission denied`), takže celý den
zůstal bez lokální zálohy a nikdo si toho nevšiml — viz `docs/nasazeni.md`, sekce 2, a
„Hlášení selhání a zastaralé zálohy" níž.

Aby ztráta klíče bez hesla neznamenala ztrátu kontroly nad serverem, je na serveru omezený
přes `rrsync` (server má `/usr/bin/rrsync` i `/usr/bin/rsync` 3.2.7) — v
`~kvalitacena/.ssh/authorized_keys` má vlastní řádek:

```
command="/usr/bin/rrsync -ro /var/backups/kvalitacena",restrict ssh-ed25519 AAAA... pull-backup kvalita-cena
```

`-ro` = jen čtení, `restrict` navíc zakazuje port/agent forwarding, pty i user-rc. Přes tenhle
klíč nejde spustit nic jiného než čtení obsahu `/var/backups/kvalitacena` — `ssh -F /dev/null -i
~/.ssh/id_ed25519_kvalitacena_backup -o IdentitiesOnly=yes kvalitacena@<host> 'id'` musí být
vždy odmítnuto. **`-F /dev/null` je nutné** — `~/.ssh/config` má pro produkční server vlastní
`IdentityFile ~/.ssh/id_ed25519` (neomezený klíč) a ssh identity z configu a z `-i` se sčítají
i s `IdentitiesOnly=yes`; bez obejití configu se serveru nabídne ten silnější klíč a restrikce
se neuplatní vůbec (ověřeno 2026-08-29 přímo tady při zavádění).

Zřízení (jednorázově):

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519_kvalitacena_backup -C "pull-backup kvalita-cena"
# obsah ~/.ssh/id_ed25519_kvalitacena_backup.pub vlož na server jako JEDEN řádek do
# ~kvalitacena/.ssh/authorized_keys ve tvaru výš (command=...,restrict PŘED veřejným klíčem).
```

Bez `BACKUP_SSH_KEY` (soubor neexistuje) skript spadne zpátky na starší chování — klíč podle
`~/.ssh/config`, typicky chráněný heslem — funguje jen dokud je uživatel přihlášený a klíčenka
odemčená.

Funguje to jen dokud je PC zapnuté; když je vypnuté, den se přeskočí — další běh ho doplní,
protože server má vlastní retenci 14 dní (`ops/backup.sh`, `RETENTION_DAYS`). Retence na lokálu
(GFS) a na serveru (dny + strop na počet) je popsaná výš v „Retence a úklid".

### Hlášení selhání a zastaralé zálohy

Kontrola čerstvosti (viz „Retence a úklid" výš) běží v `trap ... EXIT`, takže se spustí i když
`rsync`/přihlášení selže pod `set -e` — dřív by selhání před koncem skriptu kontrolu úplně
přeskočilo a v `pull.log` by zůstal jen tichý řádek chyby. Při selhání běhu (nenulový exit kód)
nebo zálohy starší než 2 dny navíc přijde desktopová notifikace (`notify-send`, jen na tomhle
stroji, nikdy při úspěchu) — bez lokálního MTA je to jediný kanál, kterého si uživatel na
desktopu skutečně všimne.

**Slepé místo:** obě hlášení žijí uvnitř skriptu, takže nepomůžou, když se skript vůbec
nespustí — to kryje až heartbeat („Monitorování" níž). Přesně tak zůstal lokál od 2026-09-19 do 2026-10-28 bez jediné zálohy — repo se
přestěhovalo do jiného adresáře a crontab volal starou cestu, shell selhal už na přesměrování
logu (`docs/nasazeni.md`, sekce 1, „Přechod na CAX11"). Po přesunu repa zkontrolovat
`crontab -l`; nejnovější soubor v `backup/` nesmí být starší než den.

## Monitorování

Dvě nezávislé věci, obě běží **mimo** produkční server i mimo PC provozovatele — hlídač na
hlídaném stroji mlčí právě tehdy, když je potřeba.

### Heartbeat záloh (healthchecks.io)

`backup.sh` i `pull-backup.sh` po úspěchu pingnou adresu u [healthchecks.io](https://healthchecks.io)
(zdarma do 20 kontrol) a služba pošle e-mail, když ping **nepřijde** včas. To je rozdíl proti
hlášením uvnitř skriptů: obě dosavadní tichá selhání (cron na serveru 5 dní v 2026-08,
`pull-backup.sh` od 2026-09-19 do 2026-10-28) vznikla tím, že se skript vůbec nespustil.

Skript posílá tři signály (`lib-heartbeat.sh`): `/start` na začátku, holou adresu po úspěchu,
`/fail` při selhání (upozornění přijde hned, nečeká se na lhůtu). U `pull-backup.sh` je úspěch
jen běh, po kterém je nejnovější stažená záloha mladší než 2 dny — úspěšný `rsync`, který nic
nového nepřinesl, se hlásí jako selhání. Nedostupnost healthchecks.io zálohu nikdy neshodí.

Zřízení (jednorázově):

1. Účet na healthchecks.io, e-mail pro upozornění.
2. Kontrola **„záloha server"**: Schedule → Cron `0 3 * * *`, časové pásmo UTC, Grace Time 2 h.
   Adresu (`https://hc-ping.com/<uuid>`) vložit na serveru do `.env` jako
   `BACKUP_HEARTBEAT_URL=…`.
3. Kontrola **„záloha lokál"**: Period 1 den, Grace Time 2 dny (PC bývá vypnuté — dřívější
   upozornění by chodilo každý víkend). Adresu uložit na PC mimo repo:
   ```bash
   mkdir -p ~/.config/kvalitacena
   echo 'PULL_HEARTBEAT_URL=https://hc-ping.com/<uuid>' > ~/.config/kvalitacena/pull-backup.env
   chmod 600 ~/.config/kvalitacena/pull-backup.env
   ```
4. Ověřit: spustit oba skripty ručně a v přehledu healthchecks.io zkontrolovat, že obě kontroly
   zezelenaly. Pak jednou vyzkoušet i upozornění (tlačítko „Send Test Notification").

Adresy jsou tajemství (kdo ji zná, může pingat za skript), proto `.env` a soubor v `~/.config`,
ne repo. Bez nich je heartbeat vypnutý a skripty se chovají jako dřív.

### Dostupnost (GitHub Actions)

`.github/workflows/uptime.yml` zhruba každých 15 minut zkontroluje `/actuator/health`, úvodní
stránku webu, GraphQL přes doménu webu a platnost TLS certifikátů (méně než 14 dní = chyba,
Caddy obnovuje ~30 dní předem). Každá kontrola má tři pokusy, takže restart při nasazení
e-mail nevyvolá. Při selhání pošle GitHub e-mail tomu, kdo plán workflow naposledy upravil
(Settings → Notifications → Actions musí mít zapnuté „Send notifications for failed workflows").

- Ruční spuštění: `gh workflow run uptime.yml`, výsledky `gh run list --workflow uptime.yml`.
- Plán GitHubu není přesný (zpoždění i desítky minut) a **po 60 dnech bez aktivity v repu se
  plánované workflow vypne** — přijde o tom e-mail; zapnout `gh workflow enable uptime.yml`.

## `pull-env.sh`

Spouští se na **PC provozovatele**, ne na serveru (tam skript sám odmítne běžet). Stáhne
produkční `.env` přes `ssh` a uloží ho na lokální stroj **zašifrovaný** do
`backup/kvalitacena-prod.env.gpg` (`gpg --symmetric`, AES-256). Čistý text se na lokální disk
nezapíše vůbec — drží ho jen proměnná v paměti skriptu, dokud ho nepřevezme `gpg`. Stahování
a šifrování jdou záměrně po sobě, ne rourou: dotaz `ssh` na otisk serveru a dotaz `gpg` na
heslo by se jinak přetahovaly o terminál. Heslo se zadává přímo v terminálu
(`--pinentry-mode loopback`), funguje tedy i bez grafického prostředí. V tomhle režimu se gpg na
zopakování hesla neptá — skript proto hotovou zálohu hned rozšifruje a porovná se staženým
obsahem. Druhé zadání hesla je tahle kontrola; překlep zastaví uložení.

V `.env` je `EMAIL_ENC_KEY`, `JWT_SECRET` a heslo k databázi. Záloha databáze leží ve stejné
složce a obojí spolu putuje na externí disk a NAS, takže s nešifrovaným `.env` by nálezce disku
přečetl e-maily všech uživatelů; samotný dump je bez klíče nečitelný.

```bash
./ops/pull-env.sh                                  # heslo se zadává dvakrát (šifrování + ověření)
gpg --decrypt backup/kvalitacena-prod.env.gpg      # obnova — čistý text jen na výstup
```

Spouští se ručně po každé změně `.env` na serveru (z cronu nejde, `gpg` se ptá na heslo). Heslo
patří do správce hesel, **ne** na disk vedle zálohy — a nesmí se ztratit: bez něj je soubor
k ničemu a po zániku serveru by s ním zmizel i klíč k e-mailům v záloze databáze. Nová kopie
přepíše starou až po úspěšném zašifrování (dočasný soubor + přejmenování), takže přerušené
stahování poslední dobrou zálohu nezničí.

Skript nahrazuje dřívější `scp` do nešifrovaného `backup/kvalitacena-prod.env`. Starou kopii
smazat přes `shred -u` (i na externím disku a NAS); skript na ni při každém běhu upozorní.

## Zkouška obnovy — udělat PŘED zapnutím cronu, ne až při skutečné nehodě

`docs/nasazeni.md` to vyžaduje explicitně: „vyzkoušet obnovu na čistou instanci, ne jen že záloha
proběhla bez chyby." Nejjednodušší způsob je druhá, dočasná Hetzner instance (u hodinové
fakturace stojí zkouška pár korun):

1. Na čisté instanci: `git clone`, `cp .env.example .env`, doplnit `POSTGRES_USER` **stejný
   jako na produkci** (dump obsahuje `ALTER ... OWNER TO <uživatel>`, s jiným jménem obnova
   v kroku 3 skončí na neexistující roli), `POSTGRES_PASSWORD` libovolné a stejná tajemství
   jako na produkci (jinak by po obnově nešlo dekódovat uložené e-maily).
2. `docker compose -f compose.prod.yaml up -d postgres` — jen databáze, počkat, až naběhne.
3. Obnovit databázi ze zálohy:
   ```bash
   zcat db-<timestamp>.sql.gz | \
     docker compose -f compose.prod.yaml exec -T postgres psql -q -v ON_ERROR_STOP=1 \
       -U "$POSTGRES_USER" -d kvalitaacena && echo "OBNOVA OK"
   ```
   **`ON_ERROR_STOP=1` je nutné** — bez něj psql chybu jen vypíše a pokračuje dál, takže
   napůl obnovená databáze (tabulky, jejichž `COPY` selhal, zůstanou prázdné) vypadá jako
   úspěšná obnova. Při chybě smazat volume databáze a začít krokem 2 znovu.

   **Zálohy starší než 2026-10-28 15:31** mají v těle `core.norm_text` natvrdo OID slovníku
   (`'16819'::regdictionary`), který v čerstvé databázi neplatí — `COPY` do každé tabulky
   s indexem nad `norm_text` pak selže na „cache lookup failed for text search dictionary".
   Takovou zálohu obnovit přes `sed` vložený mezi `zcat` a `docker compose`:
   ```bash
   sed "s/'16819'::regdictionary/'public.unaccent'::regdictionary/"
   ```
   Novější zálohy už mají jméno slovníku (migrace `2026-10-28/01-norm-text-portable.yaml`,
   produkce ho má od obnovy na nový server) a úpravu nepotřebují.
4. Obnovit média do volume (appka musí být předtím aspoň jednou nastartovaná, ať volume existuje):
   ```bash
   docker run --rm \
     -v kvalita-a-cena-media-prod:/data \
     -v "$(pwd)":/backup \
     alpine sh -c "cd /data && tar xzf /backup/media-<timestamp>.tar.gz"
   ```
5. `docker compose -f compose.prod.yaml up -d`, ověřit v UI, že produkty/ceny/fotky ze zálohy
   skutečně existují (ne jen že appka naběhla bez chyby).
6. Smazat dočasnou instanci.

## Nouzový přístup bez fungujícího SMTP

Viz komentář u `APP_AUTH_OTP_MAIL_ENABLED` v `.env.example` — dočasně obchází to, že appka bez
SMTP nepustí dovnitř nikoho. Použít jen do doby, než SMTP poskytovatel doopravdy doručuje, a
zapnout zpátky (smazat/zakomentovat proměnnou) před pozváním dalších lidí.

## Přístup k DB z DBeaveru

Na produkční Postgres se z PC chodí **jen přes SSH tunel** — `compose.prod.yaml` publikuje
port 5432 výhradně na `127.0.0.1` serveru. Nikdy ho neměnit na holé `5432:5432`: port
publikovaný Dockerem obchází `ufw` a databáze by byla veřejná, i když `ufw status` ukazuje jen
22/80/443. Kontrola: na serveru `ss -ltn | grep 5432` musí ukázat jen `127.0.0.1:5432`, z PC
`nc -zv <server> 5432` musí selhat.

### Read-only role `kc_ctenar` (jednorázově na serveru)

DBeaver se **nepřipojuje jako `POSTGRES_USER`** — to je superuser, pod kterým běží appka, a
DBeaver umí editovat buňky v gridu, takže jeden překlik = nevratná změna v produkci. Volba
„Read-only connection" v DBeaveru je jen nastavení klienta, dá se obejít; skutečná pojistka jsou
práva role. Schéma `auth` (tokeny, šifrované e-maily, profily) role záměrně nevidí. Schéma `ai`
(fronta účtenek se stavem a `last_error`, ořezaný OCR text, návrhy modelu) vidí — hodí se
k ladění účtenek a hlavičky i řádky účtenek jsou v `core.receipt*` čitelné tak jako tak.

Heslo vygenerovat **na PC**, ne na serveru — nejlépe rovnou generátorem ve správci hesel
(aspoň 32 znaků), jinak `openssl rand -hex 32` a zkopírovat do správce. Do SQL se **nepíše**:
heredoc s heslem by zůstal v `~/.bash_history` na serveru. Role se založí bez hesla:

```bash
docker compose -f compose.prod.yaml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d kvalitaacena' <<'SQL'
CREATE ROLE kc_ctenar LOGIN;
ALTER ROLE kc_ctenar SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE kvalitaacena TO kc_ctenar;
GRANT USAGE ON SCHEMA core, agg, fx, off, ai TO kc_ctenar;
GRANT SELECT ON ALL TABLES IN SCHEMA core, agg, fx, off, ai TO kc_ctenar;
ALTER DEFAULT PRIVILEGES IN SCHEMA core, agg, fx, off, ai GRANT SELECT ON TABLES TO kc_ctenar;
SQL
```

a heslo se nastaví interaktivně (`exec` **bez** `-T`, psql potřebuje terminál):

```bash
docker compose -f compose.prod.yaml exec postgres sh -c 'psql -U "$POSTGRES_USER" -d kvalitaacena'
```
```
\password kc_ctenar
```

psql se dvakrát zeptá na heslo (vložit ze správce, na obrazovce se neukáže) a serveru pošle jen
hotový SCRAM hash — heslo nezůstane v historii shellu ani v logu Postgresu.

`ALTER DEFAULT PRIVILEGES` platí jen pro tabulky, které vytvoří role, jež ho spustila — proto
musí běžet jako `POSTGRES_USER` (pod ním Liquibase zakládá tabulky z migrací), jinak by nové
tabulky po dalším vydání zůstaly pro `kc_ctenar` nečitelné. Zrušení: `DROP OWNED BY kc_ctenar;
DROP ROLE kc_ctenar;`.

### Nastavení spojení v DBeaveru

- **Main:** Host `localhost`, Port `5432`, Database `kvalitaacena`, Username `kc_ctenar`,
  **Save password nezaškrtávat** — DBeaver Community ukládá hesla do `credentials-config.json`
  šifrovaná pevným, veřejně známým klíčem, tedy prakticky čitelně.
- **SSH:** Use SSH Tunnel, Host = IP serveru, Port `22`, User `kvalitacena`, autentizace
  klíčem `~/.ssh/id_ed25519` (passphrase neukládat) nebo přes SSH agenta, pokud ho verze
  DBeaveru nabízí. Ne klíčem `id_ed25519_kvalitacena_backup` — ten `rrsync` pustí jen ke
  zálohám, tunel s ním nevznikne.
- **General:** Connection type **Production** (barevné odlišení, potvrzování dotazů, vypnutý
  auto-commit), zaškrtnout i **Read-only connection** jako druhou pojistku a spojení
  pojmenovat „PRODUKCE …" — stejný důvod jako `prod-prompt.sh` výš.
