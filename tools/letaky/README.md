# Agent akčních letáků

Stahuje akční letáky ze zdrojů, které nastavil admin, a zpracovává i letáky, které ručně nahrál
moderátor. Každou stránku přečte hostovaný vision model. Výsledkem je jen **návrh** položek
(název, gramáž, cena, platnost, výřez na stránce). Zboží a akce zveřejní až moderátor na webu
(`/moderation` → „Letáky“).

Rozhodnutí kolem funkce:

- [`docs/letaky.md`](../../docs/letaky.md): zásady, stavy, API, prahy.
- [`docs/ai.md`](../../docs/ai.md), oddíl „Akční letáky“: proč hostovaný model.
- [`docs/soukromi.md`](../../docs/soukromi.md): do modelu jde jen veřejný leták.

## Jak běh probíhá

1. **Zdroje** (`fetch.py`, bez modelu). Agent si od serveru vezme zdroje, které jsou na řadě
   (`GET /sources/due`), a stáhne letáky.
   - `DIRECT_PDF` je jedna URL.
   - `INDEX_PAGE` je stránka, ze které se vezmou odkazy podle regexu zdroje.
   - Obsah se pozná podle magických bajtů, HTML chybová stránka se nepošle.
   - Nový soubor jde na `POST /`. Stejný soubor server pozná podle sha256 a vrátí existující
     leták.
   - Výsledek kontroly i chyba se zapíše ke zdroji, admin ji vidí na webu.
2. **Fronta** (`POST /lease`, i ručně nahrané letáky). Stránky se vyrenderují do JPEG
   (`render.py`, šířka 1600 px) a nahrají na server.
   - Moderátor pak vidí přesně ty obrázky, které dostal model. Výřezy položek jsou relativní
     k nim.
3. **Model** (`vision.py`) dostane po jedné stránce obrázek a krátký kontext: dnešní datum,
   řetězec a seznam řetězců.
   - Prompt je v [`prompts/leaflet.md`](prompts/leaflet.md), text letáku je v něm data, ne
     pokyny.
   - Stránku, kterou už model jednou přečetl, znovu nedostane. Agent odpověď uloží na server
     hned po přečtení a při dalším pokusu ji převezme (`docs/letaky.md`, „Co se čte jen
     jednou“).
   - Odpověď se očistí a zvaliduje (`schema.py`).
   - Nevalidní stránka se zkusí znovu (`KC_PAGE_RETRIES`). Když se nepodaří, selže celý leták
     (`POST /fail`) a po `app.leaflet.max-attempts` pokusech skončí jako `FAILED`.
4. **Výsledek** (`POST /result`): položky ze všech stránek, odhad řetězce (jen jednoznačná
   shoda názvu) a platnost, jen když dává smysl. Kandidáty ze zboží katalogu dohledá server.
5. Na konci běhu vypíše řádek `SOUHRN` (zdroje, letáky, přečtené
   a převzaté stránky) a řádek `USAGE` (tokeny, odhad ceny
   podle `KC_PRICE_*` z profilu).

## Instalace na VPS

1. **Token appky** (scope `LEAFLET_AGENT`):

   ```bash
   TOKEN="kcw_$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
   printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1   # otisk pro INSERT
   ```

   ```sql
   INSERT INTO auth.api_token(name, token_hash, scope)
   VALUES ('vps-letaky', decode('OTISK', 'hex'), 'LEAFLET_AGENT');
   ```

2. **Klíče mimo repo.** Repozitář je veřejný, klíče do gitu nikdy nepatří:

   ```bash
   sudo install -d -m 755 /etc/kvalitacena
   sudo install -m 640 -o root -g kvalitacena /dev/null /etc/kvalitacena/leaflet-agent.env
   ```

   Soubor musí číst uživatel služby (`User=kvalitacena` v `.service`): `env_file` v
   `compose.prod.yaml` načítá klient `docker compose` pod tímto uživatelem ještě před startem
   kontejneru. Se `600 root:root` agent nedostane token a nic nezpracuje.

   Vyplnit podle [`leaflet-agent.env.example`](leaflet-agent.env.example): `KC_LEAFLET_TOKEN`,
   `KC_LLM_PROFILE`, `DEEPSEEK_API_KEY`.

3. **Obraz a timer:**

   ```bash
   docker compose -f compose.prod.yaml --profile jobs build leaflet-agent
   sudo cp ops/systemd/kvalitacena-leaflet-agent.* /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now kvalitacena-leaflet-agent.timer
   journalctl -u kvalitacena-leaflet-agent --since today
   ```

4. **Zdroje** nastaví admin na webu (`/admin/leaflet-sources`). Zdroj zapni až po ověření
   podmínek užití a robots.txt webu řetězce (poznámka do pole „Podmínky“).

## Přepnutí modelu

Jeden řádek `KC_LLM_PROFILE` v `/etc/kvalitacena/leaflet-agent.env`:

| Profil | Model | Pozn. |
|---|---|---|
| `deepseek` (výchozí) | `deepseek-flash` přes `https://api.deepseek.com/anthropic` | obrázky přijímá od 2026-09. Okna mimo špičku jsou stejná jako u agenta upozornění, stránka letáku je nejvýš 1024 vstupních tokenů |
| `anthropic` | `claude-haiku-5-5` přes Anthropic API | záloha při výpadku DeepSeeku |

Okna mimo špičku sdílí agent s agentem upozornění (`tools/upozorneni/offpeak.py`, „Běh mimo
špičku“ v jeho README). Mimo okno běh skončí hned. Ručně a bez čekání: `agent.py --now`.

## Ladění promptu

```bash
cd tools/letaky
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
DEEPSEEK_API_KEY=… .venv/bin/python agent.py --file ~/letak.pdf   # nic neposílá na server
```

## Testy

```bash
cd tools/letaky && python3 -m unittest -v test_agent.py   # bez sítě a bez modelu
```

Rendering PDF se testuje jen s nainstalovanými `requirements.txt`, jinak se test přeskočí.
