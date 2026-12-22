# CLAUDE.md

Komunikuj s uživatelem česky.

## Přehled projektu

Komunitní aplikace pro sledování cen běžného zboží v obchodech. Uživatelé skenují mobilem čárový
kód, zapisují cenu a obchod; web ukazuje aktuální ceny, vývoj v čase a průměry napříč obchody.
Vedle řetězců se zobrazují i lokální dodavatelé (kvalita a lokálnost, ne jen cena).

Dvě zadání, která jdou proti samozřejmým řešením a určují celou architekturu:

1. **Uživatelé se nesledují** — přesto reputační systém potřebuje vazbu příspěvek → uživatel.
   Řeší se v datovém modelu (pseudonymizace po 180 dnech, žádné syrové GPS), ne v UI.
   Detaily: `docs/soukromi.md`.
2. **Komunita má být pozitivní** — proto žádné veřejné negativní hodnocení uživatelů, i když by
   bylo technicky nejjednodušší. Detaily: `docs/reputace.md`.

Rozcestník dokumentace a odůvodnění rozhodnutí: [`docs/README.md`](docs/README.md).

## Monorepo — tři samostatné aplikace

`backend/` (Spring Boot), `frontend/` (Angular), `mobile/` (Kotlin/Compose), `docs/` (datový
model, reputace, soukromí, AI, vydání — jeden zdroj pravdy pro vzorce a prahy). Konvence a
příkazy specifické pro jednu aplikaci jsou v jejím `CLAUDE.md` (`backend/CLAUDE.md`,
`frontend/CLAUDE.md`, `mobile/CLAUDE.md`) — načtou se jen při práci v daném adresáři.

Sdílený mezi aplikacemi je kontrakt API (GraphQL schéma
`backend/src/main/resources/graphql/schema.graphqls`). Frontend z něj generuje typy
(`npm run codegen`, pořadí s Prettierem viz `frontend/CLAUDE.md`); mobil typy negeneruje, ale
`GraphQlSchemaContractTest` validuje jeho dotazy — změna schématu neslučitelná s mobilem spadne
v CI a je signálem zvednout `min-android-version`.

Druhá sdílená věc je **verze** — jedno číslo pro server, web i mobil. Zdroj pravdy jsou kořenové
`VERSION` a `CHANGELOG.md`; `node tools/version/sync.mjs` z nich generuje verze v buildech
a seznamy změn — výstupy needituj ručně. Postup vydání: [`docs/vydani.md`](docs/vydani.md).

## Stav implementace

Co je hotové (a co ne): [`docs/stav-implementace.md`](docs/stav-implementace.md); nápady mimo
MVP: `docs/rozvoj.md`.

**Pasti, které z kódu nejsou vidět**, jsou v `.claude/rules/` a načítají se samy, jakmile se
pracuje se souborem dané oblasti (`paths:` ve frontmatteru):
`.claude/rules/formular-zbozi.md` (gramáž jako dvojice, odvozený `unitBase`, název v jazyce
appky, OFF jen přes `createProductFromOff`), `.claude/rules/uctenky.md`, `.claude/rules/auth.md`
(prošlý token = tichý anonym), `.claude/rules/obchody-geo.md`, `.claude/rules/recenze.md`,
`.claude/rules/ikony.md`, `.claude/rules/letaky.md`. Mobilní specifika (emulátor přes `tools/mobile/ui.py`, ne screenshot) jsou
v `mobile/CLAUDE.md`. Novou past patřící jedné oblasti zapiš tam, ne sem.

**Nástroj, který `.claude/rules/` sám nenačítá (Codex — tento soubor čte přes symlink `AGENTS.md`, ten se nikdy needituje):**
před review nebo úpravou porovnej cesty změněných souborů s `paths:` ve frontmatteru každého
`.claude/rules/*.md` a pravidla, která sedí, přečti celá — porušení pasti je nález review.

## Příkazy

### Lokální prostředí

```bash
docker compose up -d                              # PostgreSQL 17 na 127.0.0.1:5437
docker compose exec postgres psql -U postgres -d kvalitaacena   # psql není nainstalované lokálně
```

Příkazy a konvence pro jednotlivé aplikace: [`backend/CLAUDE.md`](backend/CLAUDE.md),
[`frontend/CLAUDE.md`](frontend/CLAUDE.md), [`mobile/CLAUDE.md`](mobile/CLAUDE.md).

## Architektura, která se později mění nejhůř

Podrobný datový model je v `docs/datovy-model.md`; tady jen to, co je nutné znát před jakoukoli
změnou v daných oblastech.

### Oddělení schémat kvůli ODbL

PostgreSQL schémata: **`core`** (vlastní data), **`auth`**, **`agg`** (agregáty pro grafy),
**`off`** (Open Food Facts), **`osm`** (rezervace, zatím bez tabulek), **`fx`** (kurzy ČNB, appka
sem píše), **`ai`** (fronta zpracování účtenek, `docs/ai.md` — mimo čistý export).

Open Food Facts **i OpenStreetMap** jsou pod ODbL se share-alike podmínkou. Oddělení schémat je
**politika vědomě přísnější, než ODbL vyžaduje** (`docs/datovy-model.md`) — žádný hromadný ani
podstatný výřez `off.*`/`osm.*` se nekopíruje do `core.*`. Dvě výjimky, obě omezené na jeden
záznam, který si člověk vybral a potvrdil: jednotlivě zvolený geokódovaný výsledek (lat/lon +
`osm_ref`) se do `core.store` uložit smí s `geo_source` jako značkou původu (`data_origin`
zůstává `OWN` — odtud je jen BOD), a jednotlivě potvrzená provozovna z nabídky `nearbyOsmStores`
smí přinést i název a adresu, ty se ale značí `core.store.data_origin = 'OSM_DERIVED'` a
vypadávají z čistého exportu. UI vždy uvede zdroj. Čistý export vlastních dat je `pg_dump
--schema=core --schema=agg`, z něj musí vypadnout řádky s `data_origin <> 'OWN'` a data
soukromých tabulek (`core.receipt*`, `core.feedback*` — úplný příkaz v `docs/datovy-model.md`). Aplikační DB
uživatel má na `off`/`osm` jen `SELECT`, zapisuje jen synchronizační job.


### `core.price_observation` je jádro aplikace

- **`net_content_base` (gramáž/objem) se snapshotuje na observaci**, ne odkazuje na aktuální
  hodnotu z produktu — jinak by pozdější oprava gramáže přepsala jednotkové ceny celé historie.
- **`observed_at` (kdy to uživatel viděl) ≠ `created_at`** (kdy to došlo na server) — kvůli
  offline zápisu z mobilu.
- **`price_kind` (REGULAR/PROMO/CLUB_CARD/CLEARANCE/MULTIBUY) je součástí klíče agregátu**
  I unikátního indexu observace (`uq_price_observation_submitter_kind_per_day`) — akční,
  klubová a běžná cena se nikdy nemíchají do jedné řady, a zároveň jde stejný den zapsat víc
  cen různého druhu z jedné cenovky (`submitObservations`, jedna transakce, kolize jediného
  druhu shodí celou dávku).
- **Vnitroobchodní kódy váhového zboží nejsou globální identifikátor** — mají povinný `chain_id`
  (`core.product_code.code_type = STORE_INTERNAL`). EAN se normalizuje na GTIN-14.

### Agregace jsou tabulky (`agg.price_current`, `agg.price_daily`), ne materialized view

Váhy záznamů se mění zpětně (klesne něčí reputace, odhalí se sybil klastr), takže je potřeba
cílený přepočet konkrétních buněk přes `agg.recompute_queue` — `REFRESH MATERIALIZED VIEW` by
při milionech observací přepisovalo zbytečně celou view. Graf se čte vždy z `agg.price_daily`,
nikdy ze syrových observací. Národní cena je **medián mediánů** (nejdřív uvnitř provozovny, pak
přes provozovny).

### Recenze

Hvězdičky + volitelný text jsou jeden záznam (`core.product_review`) a je to **první veřejný typ
v API, kde je autor vidět** — podrobnosti `.claude/rules/recenze.md` a `docs/soukromi.md`,
„Podepsaná recenze".

### Lokalizace: `docs/lokalizace.md` je jeden zdroj pravdy

Jazyky, země→měna→locale, kontrakt chyb, pravidla `{0}`/`{{param}}` a i18n guardy patří tam.
Klíčové před změnou v katalogu/cenách:

- **Měna je součástí primárního klíče `agg.price_current`/`agg.price_daily`.** Nový sloupec bez
  úpravy PK/indexů by vážený medián tiše mísil napříč CZK/EUR/PLN — bez chyby při zápisu, jen
  špatné číslo v grafu. Index má `currency` **před** `unit_price`.
- **Přepočet do zobrazovací měny je jen čtecí vrstva, nikdy se neukládá do `agg.*`.** Kurz musí
  být vždy platný K DATU CENY, nikdy dnešní — jinak by graf vývoje ceny v cizí měně mísil pohyb
  ceny s pohybem kurzu. USD je jen zobrazovací, nejde v ní zapsat cenu (`app.fx.display-
  currencies` ≠ `app.i18n.country-currency`).
- **Volba jazyka je na klientovi, země patří k účtu.** Zemi si web i mobil přebírají z
  `auth.app_user.country` a do dotazů ji posílají výslovně. `auth.app_user.locale` slouží výhradně
  asynchronnímu výstupu (OTP e-mail) — appka z něj nikdy nerozhoduje, co klient uvidí, jen se
  tam volba klienta uloží.
- **`values/` na Androidu je čeština** (zdroj i fallback), ne angličtina — vědomé rozhodnutí,
  appka vznikla pro český trh.

### Reputace: vzorce jsou jen v `docs/reputace.md`

V MVP je jen složka `L` v `PriceAggregationService.weightFor()` (anonym 0,15 / registrovaný
1,00), `f_recency` u aktuální ceny a vážený medián; zbytek vzorce je cílový stav. Prahy patří do
`docs/reputace.md`, ne jako konstanty rozeseté po kódu.
Klíčové už teď: souhlas (až bude implementovaný) se musí počítat **leave-one-out** (medián bez
vlastního záznamu uživatele), jinak si osamělý přispěvatel vždy "potvrdí sám sebe".

### UI: rozestupy, typografie a barvy jsou jen v `docs/design.md`

Zdroj pravdy je [`docs/design.md`](docs/design.md) — **hodnota, která není tam, do kódu
nepatří**. Tokeny `--kc-*` ve `frontend/src/styles.css`, `Spacing.*` v mobilu; existující kód se
nepřepisuje plošně, narovnává se při doteku souboru.

Dvě věci, které z kódu nejsou vidět: **nová obrazovka není hotová, dokud neobslouží čtyři stavy**
(načítání, prázdný, chyba, offline — offline je tady věcný požadavek, ceny se zapisují v obchodě
bez signálu), a **tmavý režim má mobil, web ne** (`ng-zorro-antd.min.css` je světlá
předkompilovaná varianta; je to vědomá hranice, ne opomenutí).

### Agenti pro Claude Code

`.claude/agents/` (commituje se) rozděluje práci mezi modely: `ui-web` (Opus, high — drobné úpravy
přes `model: sonnet` při volání), `ui-mobil` (Opus, high), `testy`/`revizor-docs` (Sonnet),
`pruzkumnik`/`logy` (Haiku). Nenastavuj
`CLAUDE_CODE_SUBAGENT_MODEL` — přebilo by `model:` ve všech definicích.

## Konvence

- `group = 'cz.kvalitacena'`/`applicationId`, package `cz.kvalitacena.*` napříč backendem i
  mobilem
- **Komentáře, commit zprávy a dokumentace česky**, identifikátory v kódu anglicky
- **Každá nová úprava = nová větev** (`git checkout -b`), nikdy práce rovnou na `main` — ten má
  na GitHubu ruleset „změny jen přes pull request" (přímý push skončí na `GH013`). Commitovat
  průběžně a tematicky (jedna ucelená změna = jeden commit), ne jedním velkým commitem na konci.
  Výjimka jen po výslovné domluvě.
- Pouze svobodné licence knihoven (MIT/Apache-2.0/BSD/EPL) — žádné knihovny s rizikem budoucí
  placené licence (proto např. ZXing místo ML Kit pro skenování, `cube`/`earthdistance` místo
  PostGIS)
- Konvence a odsazení specifické pro jednu aplikaci jsou v jejím `CLAUDE.md` (viz „Monorepo"
  výš)
