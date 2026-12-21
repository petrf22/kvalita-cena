# Agent nálezů ke zboží (vadné zboží a vítězové testů)

Jednou denně, vždy mimo špičku poskytovatele modelu (viz „Běh mimo špičku"), projde úřední
zdroje víc zemí a výsledky testů.
Ke každé položce připraví krátké shrnutí ve všech jazycích appky a pošle **nález** na server.
Server podle pravidel rozhodne, co dál:

- **Úřední zdroj a EAN, který zdroj výslovně uvádí:** zboží najde, nebo založí. Propojí ho
  a nález hned zveřejní.
- **Úřední zdroj bez shody EAN:** nález zveřejní v přehledu „Nová upozornění" a k tomu navrhne
  vazby podle značky a názvu, ty jdou do fronty.
- **Nález z webového vyhledávání:** vždy jde do fronty moderátora.

**Klíčem je EAN.** Uživatel, který má zboží se stejným EAN, se o nálezu dozví ve svém jazyce
bez ohledu na zemi zdroje.

Rozhodnutí kolem této funkce jsou v těchto dokumentech:

- [`docs/upozorneni.md`](../../docs/upozorneni.md): pravidla nálezů, zdroje, API.
- [`docs/ai.md`](../../docs/ai.md), oddíl „Upozornění ke zboží": proč DeepSeek a co smí
  rozhodnout automat.
- [`docs/soukromi.md`](../../docs/soukromi.md): do modelu jdou jen veřejné položky ze zdrojů.
  Najdeš tam i upozornění na vlastní zboží.

## Jak běh probíhá

1. **Sběr** (`sources/`, bez modelu). Každý zdroj je samostatný modul a chyba jednoho běh
   nezastaví. Safety Gate čte týdenní XML reporty, ostatní zdroje RSS. HTML výpis jen tam,
   kde nic jiného není (AGES, GIS). Položka z výpisu nemá vlastní text: když nejde stáhnout
   detail, agent ji odloží na další běh (zůstane v `/items/pending`), nepošle modelu jen
   titulek. Kurzor Safety Gate je datum A číslo reportu — víc reportů se stejným datem se
   tak při stropu `max_reports` nepřeskočí.
2. **Co je nové.** Idempotenci (`/items/seen`), odložené položky (`/items/pending`)
   a kurzory zdrojů (`/cursors`) drží server. Agent je bezstavový. Selhaný běh pokračuje
   další den tam, kde přestal.
3. **Model** (`llm.py`) běží přes Claude Code v headless režimu, `claude -p --output-format
   json`. Nemá nástroje, vlastní prompt je v [`prompts/extract.md`](prompts/extract.md).
   Položky jdou v dávkách po `KC_LLM_BATCH`. Model vrací JSON podle zadání: typ, název,
   značka, model, EAN, šarže, země, jazyk, titulek a shrnutí v každém jazyce (max. 300 znaků),
   URL, datum a jistotu. Stahuje-li položka víc různých výrobků, jsou v `vyrobky` zvlášť,
   každý jen s vlastními EAN a šaržemi (na server jako víc `subjects`). Šarže jdou celé —
   co se nevejde do limitu vazby, řeší server vazbou na celé zboží a poznámkou moderátorovi. Výstup se validuje schématem ([`schema.py`](schema.py)). Nevalidní
   výstup se zahodí a položka se zkusí znovu. U Safety Gate se fakta (druh, značka, model,
   EAN, šarže, kategorie) berou ze struktury XML, ne od modelu.
4. **Nálezy** jdou na `POST /findings`. **EAN ověřuje server**: kód musí mít platnou
   kontrolní číslici a musí se doslova vyskytovat v textu nebo struktuře položky. Agent
   posílá jako důkaz syrová data zdroje, ne výstup modelu.
5. **Výsledky testů** (zadání, fáze 2): jedno volání modelu s nástrojem `WebSearch`, nejvýš
   `KC_MAX_SEARCHES` hledání ([`prompts/tests.md`](prompts/tests.md)). Hledá se jen od
   posledního běhu (kurzor `WEB_TESTS`). Kurzor se posune, až server přijme všechny
   výsledky — výsledky z webu nemají položky v `/items/pending`, takže při odmítnutí
   (`DAILY_DRAFT_LIMIT`, výpadek) se další běh zeptá znovu. Ukládají se jen veřejně
   dostupné údaje a vždy s URL. Výsledky jdou vždy do fronty.
6. **Souhrn** se vypíše na konec běhu. Obsahuje nálezy podle zemí, nové zboží, spárované,
   zveřejněné bez vazby, frontu a zahozené EAN. Řádek `USAGE` nese spotřebu tokenů,
   počet hledání a odhad ceny (ceník `KC_PRICE_*` z profilu).

**Prvotní načtení historie** začíná od `app.notice.backfill-since` (2026-01-01, změna jen
v konfiguraci serveru, nebo `KC_BACKFILL_SINCE`). Načítá se po dávkách: Safety Gate po
`max_reports` reportech za běh (sources.json), model nejvýš po `KC_MAX_ITEMS_PER_RUN`
položkách. Zbytek čeká na serveru, takže historie doběhne za několik dní.

## Instalace na VPS

1. **Token appky** (scope `NOTICE_AGENT`):

   ```bash
   TOKEN="kcw_$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
   printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1   # otisk pro INSERT
   ```

   ```sql
   INSERT INTO auth.api_token(name, token_hash, scope)
   VALUES ('vps-upozorneni', decode('OTISK', 'hex'), 'NOTICE_AGENT');
   ```

2. **Klíče mimo repo.** Repozitář je veřejný, klíče do gitu nikdy nepatří. Soubor
   `notice-agent.env` je v `.gitignore`:

   ```bash
   sudo mkdir -p /etc/kvalitacena
   sudo install -m 600 -o root -g root tools/upozorneni/notice-agent.env.example /etc/kvalitacena/notice-agent.env
   sudoedit /etc/kvalitacena/notice-agent.env   # KC_NOTICE_TOKEN, KC_LLM_PROFILE=deepseek, DEEPSEEK_API_KEY
   ```

   Kontejner soubor čte jako `env_file` (`compose.prod.yaml`, služba `notice-agent`). Docker
   compose ho načítá pod uživatelem, který příkaz spouští. Když timer běží pod `kvalitacena`,
   dej souboru vlastníka `kvalitacena` a práva 600. Hlavně ho nedávej do skupiny `docker` ani
   s právy 644.

3. **Obraz a suchý běh:**

   ```bash
   docker compose -f compose.prod.yaml --profile jobs build notice-agent
   docker compose -f compose.prod.yaml --profile jobs run --rm notice-agent --dry-run
   ```

4. **Timer** (místo cronu). V `.service` uprav `User` a `WorkingDirectory`:

   ```bash
   sudo cp ops/systemd/kvalitacena-notice-agent.service ops/systemd/kvalitacena-notice-agent.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now kvalitacena-notice-agent.timer
   systemctl list-timers kvalitacena-notice-agent.timer
   journalctl -u kvalitacena-notice-agent --since today        # souhrn běhu a řádek USAGE
   ```

   Timer tiká každých 15 minut a agent s `--scheduled` sám rozhodne, jestli běh začne (další
   oddíl). Ruční `run --rm notice-agent` bez `--scheduled` okna ani denní limit nehlídá.

Po změně promptu, zdroje nebo profilu obraz znovu sestav (`build notice-agent`).

## Běh mimo špičku

DeepSeek účtuje mimo špičku poloviční cenu. Naplánovaný běh (`agent.py --scheduled`, spouští ho
timer každých 15 minut) proto začne, jen když platí obojí:

- **je v okně mimo špičku**, nejdřív `KC_OFFPEAK_START_DELAY_MIN` minut po jeho začátku
  a nejpozději `KC_OFFPEAK_END_MARGIN_MIN` minut před jeho koncem (rezerva, aby běh doběhl
  ještě za poloviční cenu — u delších běhů ji zvětši, např. na 90),
- **ten den (UTC) ještě neběžel** — datum drží server jako kurzor `RUN`. Zapisuje se na začátku
  běhu, takže selhaný běh se nezkouší každých 15 minut znovu a dožene se další den.

Tik, který nezačne, skončí hned a do journald zapíše jen důvod a nejbližší možný start.

Výchozí okna jsou v profilu modelu (`profiles/deepseek.env`); profily bez slevy (`anthropic`,
`subscription`) žádná nemají a běh začne v prvním tiku dne. **Když DeepSeek časy změní, stačí
přepsat nastavení** — v `/etc/kvalitacena/notice-agent.env` to platí hned bez nového obrazu
(přebije profil), v profilu až po `build notice-agent`. Timer se nemění.

```bash
# UTC; „dny HH:MM-HH:MM" oddělené středníkem. Dny Mon…Sun, rozsah Mon-Fri, výčet Mon,Wed, * = denně.
# Konec ≤ začátek = přes půlnoc, 24:00 = konec dne. Navazující okna se slijí (pátek 10:00 → pondělí 01:00).
KC_OFFPEAK_WINDOWS=Mon-Fri 04:00-06:00; Mon-Fri 10:00-01:00; Mon 00:00-01:00; Sat-Sun 00:00-24:00
KC_OFFPEAK_START_DELAY_MIN=15
KC_OFFPEAK_END_MARGIN_MIN=60
KC_OFFPEAK_TICK_MIN=15        # po kolika minutách tiká timer — při změně OnCalendar změnit i tady
```

S těmito hodnotami začne běh každý den v 00:00 UTC — první tik nového dne (UTC) padne ještě do
okna, které končí v 01:00, a 00:00 je přesně hodina před jeho koncem. S rezervou 90 minut už
00:00 nevyhoví a ve všední dny se běh posune na 04:15 (o víkendu zůstává 00:00).
Konec okna je výlučný i při nulové rezervě. Okno, do kterého po odkladu a před rezervou
nepadne žádný tik timeru, se přeskočí (třeba `04:05-05:25` dá 04:20–04:25, a tam timer
netiká). Když jsou takové všechna, agent to v každém tiku zaloguje jako chybu. Chybný zápis oken ukončí agenta s kódem 2, takže je vidět
v `systemctl status`.

## Přepnutí modelu

Backend modelu se přepíná **jedním řádkem** v `/etc/kvalitacena/notice-agent.env`, kód se
nemění:

| `KC_LLM_PROFILE` | Backend | Potřebný klíč |
|---|---|---|
| `deepseek` (výchozí) | `deepseek-flash` přes `https://api.deepseek.com/anthropic` | `DEEPSEEK_API_KEY` |
| `anthropic` | Claude Haiku přes Anthropic API | `ANTHROPIC_API_KEY` |
| `subscription` | předplatné Claude Pro | `CLAUDE_CODE_OAUTH_TOKEN` z `claude setup-token` |

Profily jsou v [`profiles/`](profiles/) a obsahují base URL, model a ceník pro odhad. Klíče
v nich nejsou, jen odkaz `${VAR}` na env soubor. Proces `claude -p` nedostane token appky:
proměnné `KC_*` se mu z prostředí odeberou.

## Zdroje

Seznam je v [`sources.json`](sources.json): URL, modul, země, jazyk a podmínky použití
v poli `terms`, vše ověřené 2026-12-16. Přehled zdrojů je v `docs/upozorneni.md`, oddíl
„Zdroje". Které zdroje jsou úřední (automatika), rozhoduje **server**
(`app.notice.official-sources`), ne tenhle soubor.

### Jak přidat zdroj

1. Ověř URL, formát a podmínky použití. Hledej nejdřív API, XML, RSS a otevřená data, HTML
   až nakonec.
2. Má RSS nebo Atom? Stačí přidat záznam s `"module": "rss"`, `country`, `lang`, případně
   `prefilter_pattern`, `key_pattern`, `country_pattern` a `fetch_detail`.
3. Má jen HTML výpis? Použij `"module": "html_list"` s `link_pattern`. Stahuje se jedna
   stránka denně a detail jen u nových položek.
4. Má vlastní strojový formát? Napiš nový modul v `sources/`, vzorem je `safety_gate.py`.
   Funkce `fetch_items(source, cursor, since, fetcher, param, now)` vrací položky
   (`RawItem`) a nový kurzor. Modul zaregistruj v `sources/__init__.py` a přidej test nad
   uloženými daty v `testdata/`.
5. Je zdroj úřední? Přidej jeho `id` do `app.notice.official-sources` (`application.yml`).
   Jen tak se jeho nálezy zveřejní a propojí automaticky.

## Ruční spuštění

```bash
python3 -m venv .venv && .venv/bin/pip install -r tools/upozorneni/requirements.txt
export KC_API_URL=http://localhost:8080
export KC_NOTICE_TOKEN="$(cat ~/.config/kvalitacena-notice-token)"
export KC_LLM_PROFILE=deepseek DEEPSEEK_API_KEY="$(cat ~/.config/deepseek-key)"   # soubory s právy 600
.venv/bin/python tools/upozorneni/agent.py --dry-run                 # vše zpracuje a vypíše, nic nezapíše
.venv/bin/python tools/upozorneni/agent.py --dry-run --source SAFETY_GATE --no-tests
.venv/bin/python tools/upozorneni/agent.py                           # ostrý běh
```

`--dry-run` na server nic nezapíše: ani „viděno", ani kurzory, ani nálezy. Nálezy se pošlou
na `/findings?dryRun=true`. Server je celé zpracuje, včetně založení zboží, a pak odvolá
(rollback). Souhrn tak ukáže, co by se stalo. Model se ale volá, takže dry-run stojí tokeny.
Na VPS ho spustíš přes `docker compose … run --rm notice-agent --dry-run`.

Testy běží bez sítě a bez modelu (`claude -p` se podvrhne):
`python3 -m unittest discover -s tools/upozorneni -p 'test_*.py'`.

## Fronta ke schválení

Najdeš ji na webu v `/moderation`, záložka „Upozornění":

- **Návrhy** (`DRAFT`) jsou nálezy z webového vyhledávání a neúřední zdroje. Zkontroluj text
  a vazby, pak zvol **Zveřejnit** nebo **Zamítnout**.
- **Navržené vazby** jsou návrhy i zveřejněné nálezy s nepotvrzenou vazbou. Patří sem
  párování podle značky a modelu nebo podobnosti názvu a nové zboží spárované s nálezem
  z neúředního zdroje. Vazbu potvrď, nebo odeber a ulož. Veřejně se ukáže jen potvrzená.
- **Zveřejnil agent** (`autoPublished`): úřední nález. Je-li chybný, zvol **Stáhnout**
  (důvod je povinný). Nález okamžitě zmizí.
- Zboží, které agent založil, má `created_via = AGENT` a stav `DRAFT`. Doplníš ho nebo
  sloučíš běžnou moderací katalogu.

## Co zatím chybí

- **RASFF** má v RSS jen titulek (nebezpečí a druh potraviny), bez značky a EAN. Takové
  nálezy proto skončí jako zveřejněné bez vazby.
- **AGES a GIS** nemají RSS, čtou se z HTML výpisu. Při změně webu je potřeba upravit
  `link_pattern`.
- Slovensko nemá vlastní srovnávací testy (SOS Poprad testy nepublikuje). Za SK hledá dTest.
- dTest a VKI blokují automatické stahování. Výsledky testů proto chodí jen přes web search
  modelu.
