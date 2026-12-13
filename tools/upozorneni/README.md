# Agent upozornění ke zboží

Jednou denně projde úřední zdroje a zpravodajství o potravinách. Ke každé relevantní zprávě
připraví **návrh** upozornění: text, odkaz na zdroj a navrženou vazbu na zboží nebo řetězec
z katalogu. Nic nezveřejňuje. Návrh čeká na moderátora na webu (`/moderation`, záložka
„Upozornění"). Až tam ho moderátor zkontroluje, potvrdí vazby a zveřejní.

Rozhodnutí kolem této funkce jsou v těchto dokumentech:

- [`docs/upozorneni.md`](../../docs/upozorneni.md): druhy, platnost, zásady a API agenta.
- [`docs/ai.md`](../../docs/ai.md), oddíl „Upozornění ke zboží": proč hostované Claude API
  a proč tyhle modely.
- [`docs/soukromi.md`](../../docs/soukromi.md): do API jdou jen veřejné články a katalog.

## Jak běh probíhá

1. **Zdroje** ([`sources.json`](sources.json)): RSS/Atom. Úřední zdroje jsou Potraviny na
   pranýři, SZPI, hlavní hygienik a SVS, zpravodajství zastupuje TN.cz. U zpravodajství projde
   dál jen článek s klíčovým slovem (`feeds.PREFILTER`), jinak by model třídil stovky článků
   o politice. Zdroj mimo provoz běh nezastaví.
2. **Co je nové.** Server si pamatuje URL a otisk obsahu (`POST /items/seen`), takže agent
   nemá vlastní stav a článek nezpracuje dvakrát. Položku vrací, dokud ji agent neuzavře
   (návrh, `POST /items/processed`) — výpadek modelu nebo denní strop návrhů ji tak neztratí;
   po třech selháních (`POST /items/failed`) ji přestane nabízet. Úřední zdroje se zpracují první.
3. **Třídění** (`claude-haiku-5-5`, [`prompts/triage.md`](prompts/triage.md)): je zpráva
   o konkrétním zboží? Jaký je druh, zboží, šarže a řetězec? Výsledek se uloží na server
   (`ai.notice_source_item.triage_result`) k ladění promptu.
4. **Kandidáti** (`GET /candidates`): zboží z katalogu podle EAN (přesně), jinak podle značky
   a názvu, plus seznam řetězců.
5. **Návrh** (`claude-sonnet-5-5`, [`prompts/draft.md`](prompts/draft.md)): text vlastními
   slovy, vazby jen na vrácené kandidáty, poznámka moderátorovi, co ověřit. Duplicitu
   s nedávným upozorněním (`GET /recent`) agent nezakládá znovu.
6. **`POST /drafts`**: vazbu mimo kandidáty zahodí agent i server. Server navíc drží denní strop
   návrhů.

Výstup modelu je vždy JSON podle schématu (structured outputs, `llm.py`). Článek je
v promptu oddělený jako data (`<clanek>`) a model nemá žádné nástroje, takže text článku
nemůže nic spustit ani zapsat. Při odmítnutí bezpečnostním klasifikátorem přejde návrh na
záložní model (`fallbacks: "default"`). Když odmítne i ten, položka se přeskočí.

Na konci běhu agent vypíše spotřebu tokenů a odhad ceny. Odhad pro ~60 článků a ~3 návrhy
denně je kolem 3 USD měsíčně.

## Lokální spuštění

```bash
python3 -m venv .venv && .venv/bin/pip install -r tools/upozorneni/requirements.txt
export KC_API_URL=http://localhost:8080
export KC_NOTICE_TOKEN="$(cat ~/.config/kvalitacena-notice-token)"   # viz „Token" níž
export ANTHROPIC_API_KEY=...                                          # nebo `ant auth login`
.venv/bin/python tools/upozorneni/agent.py --dry-run                  # nic nezapíše, návrhy vypíše
.venv/bin/python tools/upozorneni/agent.py --url https://… --source TN_NOVA --dry-run
```

`--dry-run` na server nic nezapisuje: ani „viděno", ani třídění, ani návrhy. Kandidáty
z katalogu ale čte, takže backend musí běžet. `--url` zpracuje jeden článek, i když ho server
už viděl; vyžaduje `--source`, jinak by návrh nesl cizí zdroj. Hodí se k ladění promptu a k opakování položky, která v běhu selhala víckrát, než
server dovolí (`app.notice.max-item-failures`) — taková už se sama nevrátí. Najdeš ji v logu
běhu.

Agent stahuje jen veřejné `http(s)` adresy (`feeds.check_url`, i po přesměrování) — odkaz
z cizího feedu na `file://` nebo do interní sítě (`backend`, privátní rozsahy, metadata cloudu)
se odmítne; u stažení detailu článku pak agent pracuje jen s textem z RSS.

Testy běží bez sítě a bez API: `python3 -m unittest tools/upozorneni/test_agent.py`. Test
schémat se přeskočí, pokud není nainstalované SDK.

## Token

Stejný postup jako u workeru účtenek (`tools/uctenky/README.md`, „Token"), jen scope je
`NOTICE_AGENT`:

```bash
TOKEN="kcw_$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1   # otisk pro INSERT
```

```sql
INSERT INTO auth.api_token(name, token_hash, scope)
VALUES ('vps-upozorneni', decode('OTISK', 'hex'), 'NOTICE_AGENT');
```

Token smí jen číst katalog a zakládat návrhy (`/api/agent/notices/**`), nic zveřejnit.

## Produkce (VPS)

Agent běží jako krátký kontejner vedle backendu. Služba `notice-agent` je v `compose.prod.yaml`
v profilu `jobs`, takže ji `up -d` nespouští. Do `.env` na serveru přidej `KC_NOTICE_TOKEN`
a `ANTHROPIC_API_KEY`. Pak obraz sestav a zkus suchý běh:

```bash
docker compose -f compose.prod.yaml --profile jobs build notice-agent
docker compose -f compose.prod.yaml run --rm notice-agent --dry-run
```

Cron jednou denně, log mimo `/var/log/` (stejné poučení jako u záloh, `ops/README.md`):

```bash
crontab -e
# 30 6 * * * cd /home/<user>/kvalita-cena && docker compose -f compose.prod.yaml run --rm notice-agent >> /home/<user>/upozorneni.log 2>&1
```

Po změně promptu nebo `sources.json` obraz znovu sestav (`build notice-agent`).

## Co zatím chybí

- **dTest** ani **RASFF** nemají RSS. Výsledky testů a oznámení EU zatím chodí jen přes
  zpravodajství. Přidání zdroje = nový záznam v `sources.json`. Zdroj bez RSS by potřeboval
  vlastní parser v `feeds.py`.
- Měření kvality na sadě článků (obdoba `tools/uctenky/regrese.py`): přijde, až se nasbírají
  návrhy a rozhodnutí moderátora.
