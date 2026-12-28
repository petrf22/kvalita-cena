---
paths:
  - "backend/src/main/java/**/*Leaflet*"
  - "backend/src/main/java/**/*Announcement*"
  - "backend/src/main/resources/db/changelog/**/*leaflet*"
  - "frontend/src/app/features/moderation/leaflet*"
  - "frontend/src/app/features/admin-leaflet-sources/**"
  - "tools/letaky/**"
---

# Pasti: akční letáky

- **`core.price_announcement` nikdy nevstupuje do `agg.*` ani do `core.price_observation`**
  (`docs/letaky.md`, „Zásady“). Leták je oznámení obchodu, ne pozorování v regálu. Kdo ho
  „překlopí“ na observace nebo přidá do `PriceAggregationService`, nechá jednu deklaraci
  řetězce ovládnout medián přes všechny jeho provozovny. Zobrazuje se vedle agregátu jako
  `Product.announcements`.
- **Z `core` žádný cizí klíč do schématu `ai`.** Vazbu oznámení na položku letáku nese
  `ai.leaflet_item.announcement_id`, ne opačný sloupec v `core`. Čistý export
  (`pg_dump --schema=core --schema=agg`) by jinak nešel obnovit.
- **Model nic nezveřejňuje ani nepropojuje.** `/api/agent/leaflets/{id}/result` zapisuje jen
  návrh do `ai.leaflet_item` (`product_id` zůstává `NULL`, kandidáty dohledá server do
  `candidates`). Zboží a oznámení vznikají VÝHRADNĚ v `LeafletApprovalService.approve` po
  kliku moderátora. Zboží jen přes `ProductCatalogService.leafletItem`, nikdy přes `create`
  (ruční stropy bezkódového zboží moderátora nesmí blokovat).
- **Stránky a soubor letáku nejsou v `core.media`.** Leták je autorské dílo obchodu. Čte se
  jen přes `/api/leaflets/{id}/pages/{n}` pro moderátora s `private, no-store` a maže se po
  `app.leaflet.file-retention-days`.
- **`bbox` položky je relativní (0–1) k vyrenderované stránce v `ai.leaflet_page`**, ne
  k původnímu PDF. Web ho kreslí nad stejným obrázkem, který dostal model. Kdo změní rendering
  (DPI, ořez), musí stránky nahrát znovu, jinak výřezy ujedou.
- **Gramáž položky se ukládá a posílá jako dvojice** `netContentValue`/`netContentUom` jako ve
  formuláři zboží (`.claude/rules/formular-zbozi.md`). Do `net_content_base` přepočítává jen
  server (`NetContentCalculator`).
- **Snapshot gramáže oznámení se počítá z `applyOverlay(product, null)`**, ne z entity
  `core.product`. Zboží z Open Food Facts tam má gramáž NULL a jednotková cena by vyšla za
  balení místo za kg/l.
- **Zboží položky musí smět nést akci řetězce** (`ProductScopeService.isAvailableInChain`):
  globální, nebo zboží TÉHOŽ řetězce. `productSuggestions` bez obchodu vrací všechny rozsahy,
  takže kontrola patří na server (výběr i schválení, řetězec se může změnit po výběru)
  i do sloučení zboží (`ProductMergeService`, akce nemusí mít žádnou observaci).
- **Soubory stránek se mažou až po commitu** a nově zapsané se při rollbacku uklidí
  (`LeafletService.storePages`). Kdo maže soubory před commitem, nechá po rollbacku řádky
  bez souborů. Totéž platí pro web: URL stránky nese `?v=` z id řádku, obrázky se drží podle URL.
- **Klíč uloženého přečtení (`ai.leaflet_page_reading`) je sha256 vyrenderovaného JPEG.** Změna
  renderingu (šířka, kvalita, verze pypdfium2/Pillow) otisky změní a rozdělané letáky se
  přečtou znovu. Ukládá se neočištěná odpověď modelu, jen bez řetězce převzatého
  z kontextu (`agent.storable`, jinak by přešel do cizího letáku): oprava `schema.py` se projeví i na uložených
  stránkách, změna promptu ne (moderátor dá „Rozpoznat znovu“).
