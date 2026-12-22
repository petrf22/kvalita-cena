# Číselník obchodních řetězců

`core.retail_chain`: jeden řádek = jedna značka v jedné zemi. Řetězec se vybírá u obchodu, letáku,
zdroje letáků a upozornění.

## Odkud data jsou

`backend/src/main/resources/data/retail_chains.json` (UTF-8, pole `chains`, počet v `count`).
Import (`RetailChainImportRunner`) běží po každém startu serveru, stejně lokálně, v testech i v
produkci. **Aktualizace = upravit soubor a nasadit**, nová migrace není potřeba.

| Pole | Význam |
|---|---|
| `id` | Stabilní klíč, např. `cz-lidl` |
| `name` | Název pro uživatele |
| `brand_key` | Stejná hodnota = stejná značka napříč zeměmi, např. `lidl` |
| `country` | ISO 3166-1 alpha-2: CZ, SK, PL, HU, RO, AT, DE |
| `category` | grocery, drugstore, electronics, diy, furniture, general_discount, sport, fashion |
| `format` | supermarket, hypermarket, discount, convenience, cooperative, franchise, wholesale, online, organic nebo null |
| `owner` | Vlastník nebo skupina; null = nezjištěno |
| `status` | active, ownership_change, closing, planned, defunct |
| `store_count` | Orientační počet prodejen; null = nezjištěno |
| `store_count_qualifier` | exact = číslo ze zdroje, min = alespoň, approx = přibližně |
| `store_count_as_of` | RRRR nebo RRRR-MM; ukládej jako text |
| `aliases` | Další názvy pro vyhledávání a párování |
| `note` | Interní poznámka, uživatelům nezobrazovat |
| `verified` | true = záznam má zdroj; false = doplněno bez ověření |
| `source_url` | Zdroj |

## Pravidla importu

- Páruje podle `id` (`external_id`), pak podle země a slugu u řádku bez `external_id`. **Nikdy jen
  podle názvu**: Žabka (CZ) a Żabka (PL) jsou různé firmy.
- Pole, která správce změnil (`locked_fields`), a skrytí (`hidden`) nemění. `slug` taky ne, drží se
  ho čtení účtenek (`tools/uctenky/profiles/`).
- Řetězce, které v souboru chybí, nemaže. COOP TIP, Tuty, Terno, Diskont a Jednota jsou záměrně
  samostatné vedle `cz-coop`.
- Nesedí-li `count`, opakuje-li se `id` nebo je hodnota neplatná (stejná pravidla jako ve správě, `RetailChainFields.isValid`), nezapíše se **nic**; chyba je
  v logu a server běží dál.
- Výsledek je v logu: „Import řetězců <verze>: X nových, Y změněných, Z beze změny".
- Pět řádků ze staršího seedu má jiný slug než soubor (`penny-market` → `cz-penny`…), spojila je
  migrace `2026-12-22/01-retail-chain-import.yaml` a nechala jim původní název.

## Výběr a hledání

- `Query.chains` hledá v názvu i `aliases` bez ohledu na diakritiku a velikost písmen.
- Nabízí `active`, `ownership_change` a `closing`; `planned`, `defunct` a skryté zůstávají jen v DB.
- Klient **vždy posílá zemi**. V Německu jsou dvě sítě Netto a dvě Aldi, vybírá uživatel.
- Automatické předvyplnění (účtenka, mapa, agent letáků) platí jen pro jednoznačný název: nesmí být
  zároveň v `aliases` jiného řetězce téže země.
- Řetězec obchodu musí být ze stejné země jako obchod (`CHAIN_COUNTRY_MISMATCH`); změna země ve
  formuláři ho zruší.
- Zkratka (`slug`) je jedinečná jen v rámci země — dotaz podle ní musí mít i `country`.
- Řetězec cizí země se zobrazuje s kódem země („Billa (SK)").
- `null` u počtu prodejen znamená nezjištěno, ne nulu.

## Správa

`/admin/chains`, jen admin (`CHAIN_REQUIRES_ADMIN`). Uložení formuláře, který
mezitím změnil někdo jiný, server odmítne (`version`, `CHAIN_CHANGED`). Přidat, upravit, skrýt; mazání chybí, protože
na řetězec se váží obchody, ceny a letáky. `note` je interní a veřejný typ `RetailChain` ji nemá.
