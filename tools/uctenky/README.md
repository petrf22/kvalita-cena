# Worker účtenek

Pull worker, který běží **u provozovatele na PC** proti lokální Ollamě. Vyzvedává si ze
serveru naskenované účtenky, čte je a vrací vytěžený text jako **návrh**. Cenu zapíše až
uživatel potvrzením v appce.

Rozhodnutí kolem téhle funkce jsou v těchto dokumentech:

- [`docs/ai.md`](../../docs/ai.md), oddíl „Účtenky" (topologie, prahy, autentizace)
- [`docs/soukromi.md`](../../docs/soukromi.md), oddíl „Účtenky"
- [`docs/rozvoj.md`](../../docs/rozvoj.md)

Stačí standardní knihovna Pythonu 3.12, žádné `pip install` není potřeba.

## Spuštění

```bash
ollama pull glm-ocr:bf16                        # jednorázově (licence MIT)
ollama pull qwen2.5:14b-instruct                # čitelné názvy a kategorie (Apache-2.0)

export KC_API_URL=https://api.kvalitacena.cz    # lokálně http://localhost:8080
export KC_WORKER_TOKEN="$(cat ~/.config/kvalitacena-worker-token)"   # viz „Token" níž
python3 tools/uctenky/worker.py                 # smyčka: když je fronta prázdná, čeká 5 min
python3 tools/uctenky/worker.py --once          # jedna dávka a konec (cron / systemd timer)
```

Další volby:

- `--model`: jiný OCR model. Před nasazením ověř licenci, pravidlo projektu jsou jen svobodné
  licence.
- `--ollama`: adresa Ollamy.
- `--batch`: kolik účtenek si worker vezme najednou.
- `ARCHIVE_DIR=/cesta`: stáhne obrázky účtenek, u kterých uživatel **zvlášť souhlasil**
  s ponecháním pro zlepšení rozpoznávání. Stáhne je dřív, než je server po retenci smaže.
  Archiv drž mimo git.

Na čekající účtenky upozorní server e-mailem (`RECEIPT_NOTIFY_EMAIL`, `docs/nasazeni.md`),
takže worker stačí spouštět ručně s `--once`. Zkratka pro to je `tools/uctenky/run-worker.sh`:
nastaví obě proměnné výš (`KC_API_URL` jde přebít zvenku) a předá workeru další argumenty.

Když worker neběží, účtenky jen čekají ve frontě a appka funguje beze změny. Worker, který
spadne uprostřed práce, nevadí: lease po 15 minutách vyprší a účtenka se vrátí do fronty.

### Token

Worker se přihlašuje strojovým tokenem, ne účtem uživatele. V databázi je uložený jen jeho
SHA-256. Token proto vzniká na PC a na server jde jen jeho otisk; samotný token PC neopustí.

Na PC:

```bash
TOKEN="kcw_$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
echo "$TOKEN" > ~/.config/kvalitacena-worker-token && chmod 600 ~/.config/kvalitacena-worker-token
printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1   # otisk pro INSERT níž
```

Na produkčním serveru (přes ssh, v adresáři s `compose.prod.yaml`):

```bash
docker compose -f compose.prod.yaml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d kvalitaacena' <<'SQL'
INSERT INTO auth.api_token(name, token_hash, scope)
VALUES ('domaci-pc', decode('OTISK', 'hex'), 'RECEIPT_WORKER');
SQL
```

Dvě věci, na kterých to padá: role `postgres` na produkci neexistuje (uživatele nastavuje
`POSTGRES_USER` z `.env` uvnitř kontejneru, proto `sh -c`), a bez `-T` skončí `exec`
s heredocem na `cannot attach stdin to a TTY-enabled container`. Lokálně stačí
`docker compose exec -T postgres psql -U postgres -d kvalitaacena` se stejným heredocem.

Token zneplatníš příkazem `UPDATE auth.api_token SET revoked_at = now() WHERE name = 'domaci-pc';`.
Změna se projeví do 60 s.

## Jak se účtenka čte

1. **OCR**: [`ocr.py`](ocr.py). Model převádí **výhradně obrázek na text**. Každá část dlouhé
   účtenky se čte zvlášť.
2. **Spojení částí**: `parse.merge_segments`. Mobil fotí dlouhou účtenku po dílech
   s překryvem, takže řádky zopakované na hranici dvou dílů se zahodí.
   Řádek na samém okraji snímku smí být useknutý (chybí mu částka), ostatní řádky
   překryvu se musí shodovat.
3. **Struktura z textu**: [`normalize.py`](normalize.py), [`lines.py`](lines.py)
   a [`profiles/`](profiles/). Vzniká deterministicky, regexy. Každý řetězec má vlastní profil
   (hlavička, patička, vymezení bloku položek); co profil nemá, jde přes obecný profil.
   Známé tištěné poznámky se přeskakují: cena po slevě v závorce (Billa) se jen porovná
   s položkou a slevou nad ní, „Věkový limit" (Albert), „Naše cena" (COOP) a tára pod váženým zbožím
   (`0.002 kg (PT)`, Penny) se zahodí. Každý jiný řádek bez ceny zůstane vidět jako
   nerozpoznaný a vyvolá varování. V ceně za jednotku řádku s množstvím
   (`1.000 ks x 49:90 Kč /ks`) se připouští i dvojtečka, kterou OCR čte místo desetinné tečky
   (`normalize.UNIT_AMOUNT`); obecná částka ji nebere, jinak by byl částkou i čas z hlavičky.
   Když množství × cena za jednotku nedá zaplacenou částku, worker to hlásí jako varování —
   kontrolní součet chybně přečtenou jednotkovou cenu nepozná.
   Na nakloněné fotce OCR vypíše ceny na samostatné řádky nad název i pod něj
   (`lines.reattach_detached_prices`). Ty se k položkám vrátí podle pořadí, ale jen když
   počet cen sedí s počtem položek bez ceny a u každého řádku s množstvím sedí
   množství × cena. U váženého zboží se připouští zaokrouhlení na 0,10 Kč. Jinak zůstane blok,
   jak je, a varování řekne proč.
4. **Kontrolní součet**: součet položek a slev se porovná s vytištěnou částkou „Celkem"
   (`totalMatches`). Když nesedí, výsledek se přesto pošle. Uživatel řádky potvrzuje jednotlivě
   a varování zůstane v `extraction` u úlohy.
5. **Výsledek**: [`result.py`](result.py) sestaví výsledek. Slevy připojí k položce, které se
   týkají, a klubovou slevu pozná podle textu. Obrázek bez částek dostane stav `NOT_A_RECEIPT`.
   Když jsou na obrázku částky, ale žádná položka, stav je `UNREADABLE`.
6. **Čitelný název**: [`pretty.py`](pretty.py) a [`ai_pretty.py`](ai_pretty.py). Ke každému
   řádku přidá `labelDisplay` („ROHLÍK43GR" → „Rohlík 43g") a vodítko gramáže pro párování.
   Násobné balení „8X50ML" je 8 kusů po 50 ml a cena je za celé balení, takže vodítkem je
   celková gramáž 400 ml.
   Podrobně „Čitelné názvy" níž.

## Jazyk účtenky

Zadání modelů, slovník, povolená diakritika i desetinný oddělovač se řídí jazykem účtenky
([`languages.py`](languages.py), `locale.language` v dokumentu), ne češtinou:

1. Jazyk určí **doložený stát** obchodu (`locale_detect.py`): CZ → čeština, SK → slovenština,
   DE a AT → němčina, PL → polština atd.
2. Když stát chybí nebo má víc jazyků (Švýcarsko, Belgie, Lucembursko), rozhodnou **slova
   pokladny** („Summe", „MwSt", „Gegeben"). Musí být aspoň dvě a žádný jiný jazyk jich nesmí mít stejně.
3. Účtenka bez státu i cizí měny, na které žádný jiný jazyk nemá víc slov pokladny než čeština, se bere
   jako česká — stejně jako její měna a profil.
4. Jinak je jazyk **neznámý**: platí jen společný slovník a pravidla, model se na názvy neptá.
   Hádaný jazyk by do nich doplnil cizí diakritiku.

Nový jazyk je řádek v `LANGUAGES` a `COUNTRY_LANGUAGE`; slovník je volitelný.

**OCR jazyk v zadání nemá** (`Text Recognition:`), protože se pozná až z přečteného textu.
Na 17 skutečných účtenkách (2026-12-28) dalo dřívější „…v češtině" i neutrální zadání stejný rozbor
(položky, součet) a skoro stejnou diakritiku, „…v slovenčine" na třech účtenkách taky. Druhé čtení
podle zjištěného jazyka by proto jen zdvojnásobilo čas.

## Čitelné názvy

Účtenka tiskne „NUGETA ARASÍDOVÁ340G", uživatel chce vidět „Nugeta arašídová 340g". Čitelný
název je **jen pro oči a hledání**: server ho uloží vedle syrového tisku
(`receipt_line.label_display`), ale mapování označení → zboží se dál učí podle syrového tisku.
Postup:

1. **Ruční přepis celého označení**: [`slovnik/<jazyk>/nazvy.tsv`](slovnik/cs/nazvy.tsv)
   (`označení<TAB>název[<TAB>řetězec]`). Označení se porovnává jako `core.norm_label`, tedy bez
   diakritiky, interpunkce a velikosti písmen. Zdroj `DICT`.
2. **Pravidla a zkratky**: rozdělí slepené tokeny („BÍLY330G" → „BÍLY 330G") a zapíše jednotky
   kompaktně („0,5l", „43g", „3,9%"; anglicky „0.5l"). Zkratky a opravy slov bere ze slovníku
   [`slovnik/<jazyk>/zkratky.tsv`](slovnik/cs/zkratky.tsv) (`zkratka<TAB>rozepsání[<TAB>řetězec]`,
   klíč bez diakritiky; „SELS." → „Selské", „RIZKY" → „řízky"). Slova mimo slovník převede na
   malá písmena, první slovo velkým. Zdroj `RULES`. Popisek, který obchod tiskne malými
   písmeny (TAMDA), zůstane, jak je.
3. **Lokální model** (`--pretty-model`, výchozí `qwen2.5:14b-instruct`, Apache-2.0, stejný
   jako u návrhu kategorie, aby se ve VRAM nestřídaly dva; prázdné = vypnuto): dostane jen názvy se slovy, která slovník nevyřešil, jednou dávkou za účtenku.
   Zadání je v jazyce účtenky (pro němčinu i s velkými podstatnými jmény). Smí doplnit diakritiku, opravit velikost písmen a rozepsat zkratku s tečkou.
   **Každý výstup projde kontrolou** `ai_pretty.merge`: stejný počet slov, čísla a jednotky
   beze změny, písmena beze změny kromě PŘIDANÉ diakritiky z abecedy jazyka účtenky (slovenský
   název české „ě" ani „ř" nedostane; němčina smí i „KAESE" → „Käse"), zkratka smí jen pokračovat
   („sels." → „Selské"). Jiný počet slov, změněné číslo nebo jednotka zahodí celý výstup. Jednotlivé
   slovo, které neprojde („filet" → „filé"), zůstane z pravidel a ostatní se přijmou. Obojí worker
   zapíše do logu, podle něj doplň slovník. Zdroj `AI`. Výpadek modelu není chyba účtenky.

Řádek, který katalog už zná z dřívějšího spárování, se modelu neposílá a klient u něj ukáže název
zboží z katalogu (`docs/ai.md`, „Známé označení"). Slovník a model tak řeší hlavně nové texty.

Slovník je zvlášť pro každý jazyk: `slovnik/<kód>/` a pod ním `slovnik/spolecne/` se značkami, které
platí všude. Česká zkratka tak nerozepíše slovenské označení. Co patří jen do jednoho jazyka, do
společné části nepiš.

Slovník je v gitu a worker ho čte před každou dávkou. Doplňuje se ručně, nebo přes
`curate.py` (níž). Na offline ladění vypíše `replay.py` čitelné názvy pod rozborem
(`--pretty-model qwen2.5:14b-instruct` přidá i model).

## Návrh kategorie a jednotky

Když řádek nejde spárovat a uživatel zakládá nové zboží, formulář má mít předvyplněnou
kategorii a jednotku gramáže, aby stačilo zkontrolovat a uložit. Worker k tomu ke každému
řádku přidá návrh lokálního modelu (`ai_classify.py`, `--classify-model`, výchozí
`qwen2.5:14b-instruct`, Apache-2.0; prázdné = vypnuto):

- `categoryHint` je slug kategorie appky. Seznam s cestami česky si worker stáhne jednou za
  dávku z `GET /api/worker/receipts/categories` (stejný token).
- **Slovník kategorií** [`slovnik/<jazyk>/kategorie.tsv`](slovnik/cs/kategorie.tsv)
  (`slovo nebo sousloví<TAB>slug[<TAB>řetězec]`) má přednost před modelem. Model značky nezná
  a tipuje podle slov („Míša tvarohový" → tvaroh, „Uni Twister" → jogurty). Klíč se porovnává
  jako `core.norm_label` a v názvu musí stát jako celá slova; delší klíč a řetězcová položka
  vyhrávají. Hledá se v čitelném názvu i v syrovém tisku. Slovník platí i bez modelu a při jeho
  výpadku, jednotku dál navrhuje model. Patří sem jen to, co platí vždycky (značka, druh
  zboží). Slovo, které se objevuje i v jiném zboží („borůvky" je i v jogurtu), sem nepatří.
- `unitHint` je jen rozměr gramáže (`G`/`KG`/`ML`/`L`). Číslo model nedodává nikdy, to umí
  jen vytištěné označení.

Výstup projde kontrolou `ai_classify.accept`, která zahodí:
- slug mimo seznam (model občas vrátí vymyšlenou cestu `mlecko-vyrobky/jogurty` místo klíče
  `jogurty`; když je poslední segment známý slug, přijme se, protože slug je unikátní),
- jinou jednotku,
- jednotku u váhového zboží,
- jednotku, která odporuje vytištěné gramáži (hmotnost proti objemu).

Server totéž ověří znovu a uloží do `ai.receipt_line_hint`. Kategorie ze slovníku jde na
server stejnou cestou jako návrh modelu, takže formulář ji ukáže jako návrh ke kontrole.
Návrh modelu má nejnižší přednost: před ním je vytištěná gramáž a kategorie, na které se shodne podobné zboží
v katalogu (docs/ai.md, „Návrh kategorie a jednotky"). Výpadek modelu není chyba účtenky.

Offline: `replay.py … --classify-model qwen2.5:14b-instruct --categories kategorie.json`
vypíše návrh za čitelným názvem. Soubor `kategorie.json` je uložená odpověď endpointu výš.
Bez `--classify-model` vypíše jen kategorie ze slovníku, což stačí na rychlou kontrolu
úpravy `kategorie.tsv`.

## Kurátorství

Spárovat každé označení musí dnes uživatel u své účtenky. `curate.py` to dovoluje
provozovateli udělat najednou pro všechny účtenky. Ukáže nespárovaná označení **seskupená
podle řetězce**: syrový tisk, čitelný název, počet výskytů a den, kdy se objevilo naposledy.
Účtenku ani uživatele neukáže (`docs/soukromi.md`, „Účtenky"). U každého označení vypíše
nejpodobnější zboží v rozsahu řetězce.

```bash
tools/uctenky/run-curate.sh                    # produkce, token z ~/.config/kvalitacena-curator-token
tools/uctenky/run-curate.sh --chain 1          # jen jeden řetězec (id)
KC_API_URL=http://localhost:8080 KC_CURATOR_TOKEN=kcw_… python3 tools/uctenky/curate.py
```

Příkazy (`?` je vypíše):

- `Enter` nebo číslo: spáruje označení s kandidátem. Mapování platí hned (`ACTIVE/OPERATOR`)
  a nespárované řádky ostatních účtenek i strojové odhady dostanou návrh. Cenu za nikoho
  nezapisuje, tu dál potvrzuje vlastník účtenky.
- Když označení už míří na jiné zboží, `curate.py` se zeptá, jestli ho přepsat. Tak se opravuje
  špatně naučené označení.
- `h [dotaz]`: hledat zboží jinak.
- `e <název>`: opravit čitelný název. Oprava se zapíše do `slovnik/<jazyk>/nazvy.tsv`. Jazyk určí
  stát prodejny (`storeCountry`); bez něj (starší server) se do slovníku nezapisuje.
- `z ZKR=rozepsání`, resp. `zr ZKR=rozepsání`: přidá zkratku do `slovnik/<jazyk>/zkratky.tsv` pro
  všechny řetězce, resp. jen pro tento řetězec.
- `s`: přeskočit, `q`: konec.

**Úpravy slovníku commitni do gitu.** Worker ho čte před každou dávkou, takže oprava platí už
při normalizaci dalších účtenek. `--pretty-model qwen2.5:14b-instruct` dočistí názvy modelem
i tady.

Token kurátora vzniká stejně jako token workeru (viz „Token" výš), jen s jiným rozsahem
a souborem:

```bash
TOKEN="kcw_$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
echo "$TOKEN" > ~/.config/kvalitacena-curator-token && chmod 600 ~/.config/kvalitacena-curator-token
printf '%s' "$TOKEN" | sha256sum | cut -d' ' -f1
# na serveru: INSERT INTO auth.api_token(name, token_hash, scope)
#             VALUES ('domaci-pc-kurator', decode('OTISK', 'hex'), 'LABEL_CURATOR');
```

Token workeru na `/api/curator` nedosáhne a naopak. Stroj s OCR tak katalog měnit nemůže.

## Nové rozpoznání

Po opravě OCR, profilu, pravidel nebo slovníku jde už zpracovanou účtenku přečíst znovu.
Nejdřív opravu ověř offline (`replay.py` nad archivem nebo uloženým `.ocr.txt`, „Ladění
účtenky" níž), pak účtenky vrať do fronty:

```bash
tools/uctenky/run-worker.sh --requeue 123 456              # konkrétní účtenky (ID z logu workeru)
tools/uctenky/run-worker.sh --requeue-since 2026-10-01     # všechny zpracované od data (max 500)
```

Worker je vrátí do fronty a hned zpracuje. Vlastník mezitím s účtenkou pracuje dál
a o nic nepřijde: řádky, které potvrdil, ručně spároval nebo ignoroval, zůstanou. Ostatní
nahradí nová verze. Když nová verze účtenku nepřečte, platí ta stará. Podrobně
[`docs/ai.md`](../../docs/ai.md), „Nové rozpoznání".

Když worker hlásí `přeskočeno 123: already queued`, účtenka už ve frontě je. Přidané
`leased until …` znamená, že ji drží pronájem dřívějšího běhu workeru — typicky přerušeného
Ctrl+C. Ten vyprší nejpozději za 15 minut, pak ji `run-worker.sh` vyzvedne. Prázdnou frontu
hlásí `--once` větou `fronta je prázdná`.

Dokud má server obrázky (30 dní po zpracování), dělá se nové OCR i rozbor. Potom už jen
nový rozbor uloženého textu, bez OCR. Uložený text nemá patičku s DIČ, proto server k němu
pošle stát, vytištěnou měnu a jazyk z prvního rozpoznání (`locale_detect.Known`) — bez nich by se
německá účtenka přečetla českým profilem. Ten končí řádkem s celkovou částkou, takže oprava
čtení patičky se na něm neprojeví: datum nákupu ani adresa prodejny COOP z bloku terminálu
se tím nezmění.

## Dvě věci, které vypadají jako detail, a nejsou

**Strukturu nesmí tahat jazykový model.** Ověřili jsme to na reálné účtence Penny: druhý
průchod přes `qwen2.5:14b-instruct` zahodil řádek `3.000 ks x 36.90 Kč /ks`. Zůstalo jen
zaplacených 110,70, tedy trojnásobek ceny z regálu. Jindy tentýž model přejmenoval zboží,
a to kontrolní součet nezachytí. Proto model dělá jen OCR (podrobně
[`normalize.py`](normalize.py)). Jedinou výjimkou je kosmetika čitelného názvu: ta nemění
strukturu ani syrový tisk a hlídá ji deterministická kontrola (`ai_pretty.merge`).

**U váhového zboží je cena za kg/l, nikdy zaplacená částka.** Z řádku
`0,302 kg x 289,00 Kč/kg 87,30` jde na server cena 289,00 za kg.

**Země a měna se čtou z tisku, ne z profilu** ([`locale_detect.py`](locale_detect.py)). Měnu
určí jen značka u peněžního údaje (součet, cena za jednotku, hlavička sloupce). „EUR“ kdekoli
jinde nestačí, protože česká pokladna umí pod součtem vytisknout přepočet na eura. Bez značky
platí měna státu z DIČ a bez obojího předpoklad CZK (`locale.currencyPrinted = false`).
Stát určuje i časové pásmo nákupu: vytištěná hodina je místní čas obchodu. Měnu a pásmo musí mít
každý stát z `VAT_PREFIX_COUNTRY`, i když v něm katalog obchody nezná (`_RECEIPT_CURRENCY`,
`_COUNTRY_TIMEZONE`); pásma zrcadlí `ReceiptTimezone` na serveru, který podle nich určuje den kurzu.

Rozbor umí **české, slovenské a německé** účtenky. Profily řetězců platí jen pro svou zemi, takže
slovenské Tesco nečte český profil. Slovenský profil ([`profiles/slovak.py`](profiles/slovak.py))
je ověřený na Kauflandu a na pokladně malých obchodů.
Německý ([`profiles/german.py`](profiles/german.py)) je ověřený na Lidlu a REWE. Čte i **Rakousko**, tam ale
zatím bez skutečné účtenky, takže worker přidá varování; použije se i pro německy tištěnou účtenku, u které
se stát nepoznal nebo vlastní profil nemá. Účtenka z jiné země dostane správnou
měnu, ale řádky se čtou českými pravidly a worker na to upozorní. Profil další země potřebuje
reálnou anonymizovanou účtenku jako fixture. Cenu dál zapisuje server v měně potvrzeného
obchodu (`docs/lokalizace.md`, „Multi-měna“).

Stát provozovatele se pozná podle prefixu DIČ / VAT ID (`CZ64945880` → CZ). Hledá se pod
českým popiskem DIČ i pod obdobami v dalších jazycích: VAT No./Number, USt-IdNr. (DE), UID
(AT), IČ DPH (SK) a NIP (PL), a když v hlavičce není, i v patičce. Pod jiným popiskem (TVA, P.IVA,
BTW…) nebo bez něj rozhodne tvar čísla daného státu (`_VAT_SHAPES`); krátká čísla popisek
potřebují a stát nesmí odporovat vytištěné měně. Zjištěný stát jde na server
jako `storeCountry`.

Slovenské IČ DPH (`SK` + 10 číslic) platí i pod popiskem, který OCR zkomolilo. Když na účtence
není nebo se nepřečetlo, Slovensko se pozná podle slov, která tiskne jen slovenská
pokladna („Prevádzka", „eKasa", „Ďakujeme"), nebo podle popisku IČO spolu s PSČ na 0, 8 či 9
(české začíná 1-7), bez PSČ s eury u peněžního údaje (kurz pod
součtem nestačí). „Kč" kdekoli na účtence Slovensko vylučuje. OSM se na
stát neptáme: text stačí a adresa z účtenky kvůli tomu neopouští server.

**IČO z hlavičky** (`profiles/generic.py`, `find_ico`) se hledá v tomto pořadí:
1. pod popiskem IČO/IČ;
2. pod popiskem, který OCR zkomolilo („ICU", „IC0", „JČO"). Tady jen s platnou kontrolní
   číslicí (`normalize.is_valid_ico`);
3. z českého DIČ právnické osoby (`CZ` + 8 číslic = IČO).

DIČ fyzické osoby je `CZ` + rodné číslo. Za IČO se nebere a nikam se neposílá. Řádky
s IČO/DIČ, ulice nad PSČ ani kontakt nejsou název obchodu. Když je horní okraj účtenky
useknutý, název zůstane prázdný a obchod se dál hledá podle IČO a adresy.

## Soukromí

Z patičky účtenky parser vezme jen datum, čas a celkovou částku. Patičku odděluje řádek se součtem; když se
nenajde, blok položek skončí u prvního řádku o platbě, dani nebo platebním terminálu
(`normalize.without_payment_footer`), jinak by údaje z platby kartou odešly jako nerozpoznané řádky.
Německý součet se hledá jen nad platbou (`normalize.payment_start`) a syrový text končí u prvního údaje
terminálu, i kdyby se za součet vzala částka pod ním (`normalize.without_terminal`). Číslo karty, autorizační
kód, čísla pokladny ani věrnostní údaje se na server nevrátí. Hlídají to testy. Jedinou
výjimkou je adresa prodejny COOP z bloku platebního terminálu (`profiles/coop.py`,
`docs/soukromi.md`, „Účtenky“).

Obrázky na serveru navíc uživatel před odesláním maskuje na zařízení.

## Ladění účtenky

Worker si nic neukládá. Když u účtenky hlásí varování (`nerozpoznaný tvar řádku`, chybí
celková částka nebo datum), zdroj se dohledá takhle:

1. **ID účtenky** je v řádku nad varováními: `!! účtenka <ID>: <status>, … profil …`.
2. **Obrázek**:
   - Vlastní účtenka: web `/receipts/<ID>` (nebo mobil). Obrázky jsou tam do 30 dní po
     zpracování (`app.receipt.image-retention-days`). Ulož je do `uctenky/<ID>/00.jpg`,
     `01.jpg`…, tedy shora dolů.
   - Účtenka se souhlasem s archivací: `ARCHIVE_DIR=uctenky tools/uctenky/run-worker.sh`
     stáhne obrázky do `uctenky/<ID>/`.
   - Token workeru zpracovanou účtenku bez souhlasu s archivací nevydá
     (`ReceiptWorkerService.image`). Cizí účtenku bez souhlasu si provozovatel ponechat
     nesmí (`docs/soukromi.md`, „Účtenky").
3. **OCR text** je na serveru v `ai.receipt_job.raw_text`, ale jen když se našel řádek
   s celkovou částkou (`parse.server_text`). Jinak je potřeba přečíst obrázek znovu. Výsledek
   vyjde stejně jako ve workeru, protože OCR běží s nulovou teplotou a pevným seedem.

Přehrání bez serveru a bez tokenu:

```bash
python3 tools/uctenky/replay.py --save-ocr uctenky/123/*.jpg   # OCR + rozbor, uloží 00.ocr.txt…
python3 tools/uctenky/replay.py uctenky/123/*.ocr.txt          # jen rozbor, bez Ollamy
python3 tools/uctenky/replay.py --profile albert uctenky/123/*.ocr.txt
python3 tools/uctenky/replay.py --json uctenky/123/*.ocr.txt   # celý dokument
```

Díly se předávají v pořadí shora dolů. Obrázky stažené z webu nebo archivu mají jako
název UUID a glob je seřadí abecedně, tedy náhodně vzhledem k pořadí na účtence. Pak je
vyjmenuj ručně nebo je přejmenuj na `00.jpg`, `01.jpg`… Se špatným pořadím vyjde jiný
rozbor než ve workeru.

Vypíše řádky po spojení dílů (s vyznačeným řádkem celkové částky), rozebrané položky,
kontrolní součet a varování ve stejném tvaru jako worker. Rozbor dělá tentýž kód, takže
regexy se dají ladit nad uloženým `.ocr.txt` opakovaně a bez GPU. Návratový kód 0 znamená,
že součet sedí a nepadlo žádné varování.

Složka `uctenky/` je v `.gitignore`. Do `testdata/` patří jen anonymizovaná kopie
(viz „Testy" a „Nový řetězec").

**Chyba z Ollamy** (`!! účtenka <ID>: Ollama HTTP 400 …`) nese důvod, který Ollama vrátila.
Podrobnosti jsou v jejím logu: `journalctl -u ollama --since "1 hour ago" | grep -B3 "| 400 |"`.
Obrázek celé účtenky (ruční fotka bez výřezů) zabere sám ~4 050 tokenů. Výchozí kontext
Ollamy je 4 096, proto worker posílá `num_ctx` (`ocr.DEFAULT_NUM_CTX`). Bez něj se obrázek
buď nevejde vůbec („exceeds the available context size"), nebo se přepis potichu usekne.
Velmi dlouhou účtenku v jednom obrázku model navíc umí přečíst dokola (opakuje tytéž
položky, dokud nedojde kontext). Proto je lepší fotit ji po dílech.

## Testy

```bash
python3 -m unittest discover -s tools/uctenky -p 'test_*.py'
```

Stejný příkaz spouští CI (job „Worker účtenek“ v `.github/workflows/ci.yml`) u každého PR.
Testy proto nesmí sahat na Ollamu ani na server, obojí se podvrhuje (`FakeOcr`, `FakeApi`).

Fixtures v `testdata/` jsou **anonymizované**. Reálné účtenky (složka `uctenky/` v kořeni,
mimo git) do repozitáře nepatří.

## Regresní sada

Profily řetězců jsou regexy laděné na jednotky účtenek a `profiles.detect` bere první profil,
který se přihlásí — úprava jednoho tak umí tiše rozbít čtení jiného. `regrese.py` proto drží
ke každé účtence, která už jednou prošla, její OCR text a celý výsledek rozboru:

```bash
python3 tools/uctenky/regrese.py              # porovná všechny případy s očekáváním
python3 tools/uctenky/regrese.py --add        # založí expected.json tam, kde chybí
python3 tools/uctenky/regrese.py --update     # přijme změnu rozboru (přepíše expected.json)
```

**Případ** je adresář s díly `*.ocr.txt` (pořadí podle názvu, shora dolů) a souborem
`expected.json` — dokument z `parse.build_document`, tedy přesně to, co z textu udělá worker.
Porovnává se jen deterministická část (regexy, profily), jazykový model do ní nevstupuje.

Sady jsou dvě:

- `testdata/regrese/` — **anonymizované** případy v gitu. Běží v CI (`test_regrese.py`), které
  navíc hlídá, že každý případ pozná svůj profil i mezi ostatními, a vede seznam profilů, pro
  které v gitu žádný případ není (`regrese_bez_pripadu()` — dnes `coop` a `obecny`; cílem je
  prázdná množina).
- `uctenky/` v kořeni repa — **skutečné** účtenky provozovatele, mimo git. Sem sada roste:
  `replay.py --save-ocr uctenky/<n>/*.jpg` uloží OCR text vedle obrázku a `regrese.py --add`
  k němu založí očekávání. `expected.json` leží vedle účtenky a do repa se taky nedostane.

`expected.json` je pravda jen tehdy, když ho někdo zkontroloval proti účtence. `--add` proto
založí očekávání jen účtence, které sedí součet a nemá varování; ostatním až po ruční kontrole
výpisu z `replay.py` přes `--add --force`. `--update` přepisuje jen na výslovný pokyn a diff
anonymizovaných případů patří do review.

Před úpravou regexu nebo profilu: `regrese.py` musí být čisté. Po úpravě: buď je čisté dál,
nebo se liší jen případy, kterých se změna týkat měla.

## Měření kvality

Dvě čísla, podle kterých jde říct, jestli výměna modelu nebo úprava workeru pomohla.

**OCR model nad uloženými účtenkami** (lokálně, potřebuje Ollamu):

```bash
python3 tools/uctenky/regrese.py --ocr --model glm-ocr:bf16
python3 tools/uctenky/regrese.py --ocr --model <jiný-model>
python3 tools/uctenky/regrese.py --compare uctenky/metriky/<A>.json uctenky/metriky/<B>.json
```

`--ocr` vezme případy, které mají ke každému dílu obrázek stejného jména (`00.ocr.txt` ↔
`00.jpg`), přečte obrázky znovu zadaným modelem a rozbor porovná s `expected.json`: podíl
účtenek se sedícím součtem, podíl řádků se správnou cenou a množstvím (spárovaných v pořadí,
takže vypadlý řádek neposune všechny za ním) a znakovou podobnost názvů. Měření se uloží do
`uctenky/metriky/<datum>-<model>.json`; `--compare` postaví dvě vedle sebe nad společnými
účtenkami a vyjmenuje ty, které nový model čte hůř. Čím víc ověřených účtenek v `uctenky/`,
tím víc čísla znamenají — na třech účtenkách vyjde každý slušný model na 100 %.

Textové modely (čitelné názvy, kategorie) tohle neměří; jejich výstup není deterministický
a nemá „správnou odpověď" v `expected.json`. Pro ně je druhé číslo.

**Z provozu** — [`ops/sql/receipt-quality.sql`](../../ops/sql/receipt-quality.sql), jen čte:
po měsících, modelech a profilech podíl účtenek se sedícím součtem a u uzavřených účtenek podíl
řádků, kde zboží trefil stroj, kde ho musel dohledat člověk a které uživatel vyřadil; druhý
dotaz ukazuje, odkud se bral čitelný název (slovník, pravidla, model). Worker k tomu od 2026-11
zapisuje do `extraction.models` názvy všech tří modelů (`result.to_payload`) — OCR model měl
vlastní sloupec `ai.receipt_job.model` už dřív, textové nebyly zapsané nikde.

## Nový řetězec

Do `profiles/` přidej modul se třemi funkcemi (`matches`, `read_header`, `split_body`)
a zaregistruj ho v `profiles/__init__.py`. Skládání řádků je společné. K tomu patří
anonymizovaná fixture v `testdata/`, test a **případ v `testdata/regrese/`** (viz „Regresní
sada" — bez něj `test_regrese.py` spadne na profilu bez případu). Dlouhou účtenku dej do fixture po dílech
(`<řetězec>-dil1.ocr.txt`, …), aby test pokryl i spojení překryvu.

Čtvrtá funkce `parse_items` je volitelná. Patří jen účtenkám, jejichž položky společné
skládání neumí. Příklad je [`profiles/tamda.py`](profiles/tamda.py): číslované položky
s EAN na druhém řádku a překryvy dílů, které `merge_segments` nepozná. Duplicity se tam
poznají podle pořadového čísla. Druhý příklad je [`profiles/coop.py`](profiles/coop.py).
COOP tiskne množství POD název, kdežto společné skládání (Penny) ho čeká NAD názvem.
Bez vlastního rozboru by se množství přilepilo k sousední položce a kontrolní součet by
to nepoznal.
Třetí je [`profiles/tesco.py`](profiles/tesco.py): slevy Clubcard až pod mezisoučtem,
které na položku odkazují jen useknutým názvem. Položky nad mezisoučtem převede na tvar
společného skládání a nechá je složit tam.
Čtvrtý je [`profiles/winshop.py`](profiles/winshop.py) pro pokladní software WinShop:
název stojí POD řádkem s cenou, společné skládání ho čeká nad ním. Profil není řetězec,
pozná se podle tvaru účtenky, a proto se zkouší až za profily řetězců.
Pátý je [`profiles/pocet_cena.py`](profiles/pocet_cena.py) pro pokladnu se sloupci
„Polozka DPH Pocet Cena/ks Celkem" (farmářská prodejna). Tiskne částky bez koncových nul
(`395`, `181,2`), které obecná `normalize.AMOUNT` nebere, a volnější částku smí brát jen řádek
ukotvený sazbou DPH a „x". Desetinné množství bez jednotky je cena za kg, zaokrouhlení stojí
pod „Celkem".
Šestý je [`profiles/billa.py`](profiles/billa.py): mění jen hlavičku. Nahoře je sídlo firmy,
prodejna je na řádku „FIL město, ulice" bez PSČ. Sídlo se jako adresa neposílá nikdy — mají ho
všechny Billy a server by podle něj nabízel prodejnu potvrzenou u jiné účtenky. Posílá se jen
jeho PSČ (`storeHeadquartersPostalCode`), podle kterého server při `--requeue` zahodí adresu
sídla uloženou starší verzí. Server proto nasaď dřív než worker a `--requeue` spusť až potom.

**EAN z účtenky** jde na server jako `internalCode` a server podle něj spáruje zboží
(`ReceiptMatchingService.byCode`). Server kontroluje jen formát, proto worker posílá jen
kód s platnou kontrolní číslicí (`normalize.is_valid_gtin`). OCR v čárových kódech běžně
splete jednu číslici, a chybný EAN by spároval jiné zboží.
