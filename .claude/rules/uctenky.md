---
paths:
  - "frontend/src/app/features/receipts/**"
  - "mobile/app/src/main/java/cz/kvalitacena/ui/receipt/**"
  - "backend/src/main/java/**/*Receipt*"
  - "backend/src/main/resources/db/changelog/**/*receipt*"
  - "tools/uctenky/**"
---

# Pasti: účtenky

- **`ReceiptLine.labelDisplay` je vždy název od workeru, nikdy název spárovaného zboží** — vydaní
  mobilní klienti jím předvyplňují nové zboží, takže by se název odmítnutého nebo OFF zboží zapsal
  do katalogu (a `GraphQlSchemaContractTest` změnu významu neodhalí). Název zboží k zobrazení
  skládá klient z `product` (`lineLabel` na webu, `shownLabel` v mobilu; kromě nepotvrzeného
  `FUZZY`), k předvyplnění slouží jen `newProductName`.
- **Řádek účtenky s `matchSource = OFF` je `SUGGESTED` BEZ `product`** — jediná výjimka
  z `chk_receipt_line_product`. Zboží se nad OFF snapshotem založí až potvrzením řádku
  (`ReceiptReviewService.productFromOff` → `OffProductCatalogService.create`), nikdy při
  zpracování účtenky, ať se katalog neplní zbožím z nepotvrzených účtenek. Klient u `SUGGESTED`
  nesmí spoléhat na `product != null` — náhled nese `offCandidate`.
- **Zboží z účtenky není nová entita** — je to bezkódová druhová položka (u řádku s platným
  EAN, který nezná katalog ani OFF, globální zboží s tím kódem) s
  `core.product.created_via = 'RECEIPT'`, založená VÝHRADNĚ přes `ProductCatalogService
  .receiptItem` (vlastní strop `app.receipt.max-open-items`), nikdy přes `create`. Ruční stropy
  bezkódového zboží (`app.catalog.max-unconfirmed-drafts`) ho záměrně nepočítají, jinak by jedna
  velká účtenka zablokovala ruční zakládání. Dopárování smí cizí ceny přesunout až po
  souhlasných hlasech (`ReceiptItemRematchService`, `docs/reputace.md`, „Zboží z účtenky").
- **Zakrytí účtenky se čte přes `effectiveMasks`, nikdy přímo z `masks`** (mobil
  `DraftPart.effectiveMasks`, web `effectiveMasks(part)` v `receipt-mask.ts`). Přepínač
  „Zakrýt" (`masksEnabled`) masky NEMAŽE, jen je vypne, aby šel falešný poplach výchozího pásu
  hned vrátit. Kdo vezme `masks` přímo, vypálí i zakrytí, které uživatel vypnul. Nově nakreslená
  maska přepínač zase zapne (`masksEnabledAfterEdit`), jinak by šla nakreslená přes číslo karty
  ven čitelná; editor proto stav přepínače dostává a vrací spolu s maskami. A naopak:
  maska v kontrole je šrafovaný návrh, černě se vypaluje jen při odeslání
  (`ReceiptImageProcessor.burnMasks`, `renderMaskedJpeg`).
- **`core.receipt.loyalty_card_used = NULL` neznamená „bez karty", ale „nevyplněno"** — pak
  platí odhad workeru (`price_kind_guess`). `FALSE` je výslovné „bez karty" a přebije i odhad
  `CLUB_CARD` (`ReceiptReviewService.discountKind`), takže UI je volba o třech stavech, ne
  zaškrtávátko (nezaškrtnuté by vydávalo „nevyplněno" za „bez karty"). Změna volby platí jen pro
  řádky, které se teprve potvrdí — zapsané ceny se nepřepisují, proto se ukládání volby
  a zveřejnění na klientovi navzájem blokují. Klient druh ceny po slevě nepočítá sám, čte
  `ReceiptLine.discountPriceKind`. Seznam karet uživatele na server nejde, předvyplnění podle
  řetězce žije jen v zařízení (`docs/soukromi.md`, „Účtenky").
- **Účtenka: strukturu z OCR textu tahají výhradně regexy, nikdy jazykový model**
  (`tools/uctenky/normalize.py`) — model nad textem účtenky tiše zahodil řádek
  `3.000 ks x 36.90 Kč /ks` a jindy přejmenoval zboží. OCR model dělá jen obrázek → text.
  U váhového zboží jde na server cena za kg/l, nikdy zaplacená částka
  (`ReceiptReviewService.priceRows`). Cenu z účtenky zapisuje VÝHRADNĚ potvrzení uživatele
  (`confirmReceiptLines`), `evidence_kind` nastavuje jen server. Obrázky účtenek nejsou
  v `core.media` (ta je veřejná) — `docs/soukromi.md`, „Účtenky".
- **„EUR" kdekoli na účtence neznamená účtenku v eurech** — česká pokladna umí pod součtem
  vytisknout přepočet. Měnu určí jen značka u částky (`tools/uctenky/locale_detect.py`). Doložená
  měna je `core.receipt.printed_currency`; `currency` může být odhad, takže se podle ní nesmí nic
  zakazovat ani vyřazovat. Vytištěnou měnu výběr obchodu nepřepisuje a cena se v obchodě s jinou
  měnou nezapíše.
- **Částka z účtenky se na klientovi formátuje jen přes `FormatService.receiptMoney`
  / `ReceiptMoney`** (původní měna, přepočet v závorce). `MoneyPipe` a `rememberMoneyFormatter`
  vydávají neznámou měnu za koruny.
- **Slovenské „SPOLU" nemusí být součet účtenky** — Kaufland ho tiskne až v rozpisu DPH. Nahoře na
  účtence je navíc sídlo firmy, prodejna je pod „Prevádzka:" nebo druhá adresa
  (`tools/uctenky/profiles/slovak.py`).
- **Kontrolní součet nepozná váhové zboží zapsané za zaplacenou částku** — český Kaufland tiskne
  „0,600 kg * 59,90 35,94" (hvězdička, bez „Kč/kg") a bez vlastního profilu z toho bylo zboží za
  35,94 místo 59,90 za kg, přestože součet seděl. U nového tvaru účtenky zkontroluj i jednotkové ceny.
- **Adresa v hlavičce může být sídlo řetězce** (Billa: Modletice, prodejna až na řádku „FIL").
  Sídlo a IČO sdílí všechny pobočky, takže poslané jako adresa prodejny přenese obchod potvrzený
  u jedné účtenky na všechny ostatní (`findConfirmedStoreForHeader`). Chybějící adresa při novém
  rozpoznání starou NEMAŽE; sídlo se zahodí, jen když profil pošle `headquarters_postal_code`.
- **`storeAddressRaw` se rozkládá na třech místech stejně** — server
  `ReceiptMatchingService.splitAddress`, web `receipt-store-prefill.ts`, mobil
  `ReceiptStorePrefill.kt`. Tvar skládá `tools/uctenky/result.py`; změna patří do všech čtyř.
- **Uložený syrový text nestačí k určení státu ani jazyka** — patička s DIČ v něm není. Při novém
  rozpoznání po retenci je proto dodá server (`WorkerReceiptJob.storeCountry/printedCurrency/language`
  → `locale_detect.Known`). Nový údaj z patičky, na kterém závisí volba profilu, musí jít stejnou
  cestou, jinak horší rozbor tiše nahradí správné ceny.
- **Součet v rozpisu daně vypadá jako celková částka** („Gesamtbetrag 5,42", „SPOLU") a stojí až pod
  údaji terminálu. Řádek se součtem zároveň určuje, kde končí text pro server, takže chybný součet
  znamená i únik platebních údajů — hledej ho jen nad platbou (`normalize.payment_start`).
  Pojistka pro všechny profily je `parse._split_body`: součet pod platbou nebo terminálem zahodí.
  `split_body` profilu proto v parse.py nikdy nevolej přímo.
  Hranici určí `normalize.payment_boundary` a platí pro součet i pro ořez položek — druhý odhad by
  buď pustil platbu mezi zboží, nebo smazal „Hotové jídlo". Nový tvar platby přidej tam a ověř, že
  nechytá zboží („KOOL-AID", „Karta 39,90").
- **Elektronická účtenka (`origin = ELECTRONIC`) nemá úlohu, obrázky ani souhlas** — kód, který
  u zpracované účtenky čeká `ai.receipt_job`, `images_deleted_at` nebo `consent_version`, na ní
  spadne nebo tvrdí, že se obrázky smazaly. PDF ani jeho text se na server neposílá ani při chybě
  čtení (`docs/soukromi.md`, „Elektronická účtenka").
- **„cca 0.4541 kg" na dokladu Rohlíku je navážený kus, „cca 0.25 kg" balení** — pozná se podle
  čtyř desetinných míst. Navážený jde za kg a váha se z `label` odstraní, jinak by každé vážení
  bylo pro párování nové zboží; u balení velikost zůstává v `label` (učení párování) i v `labelDisplay`
  (podle něj se zakládá a hledá zboží z účtenky), jinak dvě velikosti skončí u jednoho zboží.
- **Text, který parser nezařadí, je důvod doklad odmítnout, ne ho připojit k názvu** — záhlaví další
  strany nese číslo objednávky a název zboží jde do sdíleného katalogu.
