---
paths:
  - "frontend/src/app/features/product-form/**"
  - "mobile/app/src/main/java/cz/kvalitacena/ui/product/**"
  - "backend/src/main/java/cz/kvalitacena/service/*Product*.java"
  - "backend/src/main/java/cz/kvalitacena/service/*Catalog*.java"
  - "backend/src/main/java/cz/kvalitacena/service/NetContent*.java"
  - "backend/src/main/java/cz/kvalitacena/service/Off*.java"
  - "backend/src/main/java/cz/kvalitacena/service/PriceObservationService.java"
---

# Pasti: formulář zboží, gramáž, názvy, OFF

- Sken/zadání EANu, který v katalogu není, ale zná ho Open Food Facts, se ukládá VÝHRADNĚ přes
  `createProductFromOff`, nikdy přes `createProduct` — jinak by OFF hodnoty skončily zkopírované
  do `core.product`, což ODbL share-alike zakazuje (`docs/datovy-model.md`, „Oddělení schémat
  kvůli ODbL"). `OffProductCatalogService.create()` je nechává v `core.product` `NULL`; spojení
  vzniká až čtením v `ProductOverlayService`.
- **Gramáž/objem se do serveru posílá VŽDY jako dvojice `netContentValue`/`netContentUom`** —
  nikdy jen jedna z nich. Jednotku si od 2026-09 vybírá uživatel v comboboxu před číslem
  (`NET_CONTENT_UOM_CHOICES`: g/kg/ml/l), takže samotné číslo nic neznamená: 250 spárovaných
  s `KG` místo `G` je 1000× jiná hmotnost. `CatalogEditService.updateProduct` chybějící půlku
  doplní ze starého uloženého snapshotu, takže rozpojená dvojice tiše spočítá úplně jiné
  `net_content_base`. U `createProductFromOff` platí navíc, že se posílá jen skutečně změněná
  dvojice (jinak obojí `null`, ať hodnotu dál dodává OFF — `netContentForOffSubmit`
  v `product-form-validation.ts` / `ProductFormViewModel.kt`); u `updateProduct` musí dvojice
  dorazit i tehdy, když se změnila jen jednotka gramáže nebo přepínač váhového zboží, ne jen
  samotné číslo (`netContentForUpdateSubmit`/`buildUpdateProductInput`).
  `ExternalProductCandidate.netContentValue` chodí v jednotce z OFF (typicky `G`/`ML`,
  `OffNetContentConverter`) a formulář ji přebírá, jak je — nic se nepřepočítává. Do kg/l/ks
  převádí výhradně server (`NetContentCalculator` → `net_content_base`), klient nikdy neposílá
  přepočtenou hodnotu.
- **`unitBase` se od 2026-09 ODVOZUJE z vybrané jednotky, formulář se na něj neptá**
  (`unitBaseForUom`: g/kg→`MASS`, ml/l→`VOLUME`, nevybráno→`COUNT`) a do serveru chodí výhradně
  z `visibleNetContent` — jediného místa, kde vzniká, spolu s očištěnou gramáží a příznakem
  váhového zboží. Dřívější volba „Kus / Hmotnost / Objem" zmizela, protože `COUNT` znamenal
  přesně totéž co nevyplněná gramáž (`net_content_base = 1`, cena za balení — kusovou hodnotu
  formulář nikdy poslat neuměl) a nutil odpovídat na otázku, na kterou u rohlíku odpověď není.
  **Váhové zboží gramáž ignoruje úplně** (`NetContentCalculator` vrací 1 ještě před kontrolou
  jednotky a `PriceObservationService` bere základ z `QuantityBasis` u zápisu ceny), takže
  formulář po zapnutí přepínače celý blok skryje; `visibleNetContent` proto váhové zboží řeší
  jako PRVNÍ větev a `storedUnitBase` mu drží `VOLUME` u zboží, které ho už má.
- **Pole „Název" ve formuláři je VŽDY v jazyce appky** a cizojazyčný název z OFF se do něj
  nikdy nepředvyplňuje (`offCandidateDefaults`/`offNamesFrom` berou jen `names[lang]`) — jinak
  by se němčina uložila jako český název, což je přesně ta chyba, kvůli které vícejazyčnost
  vznikla. Cizojazyčná varianta se ukáže v upozornění a v sekci ostatních jazyků (ta se
  ZÁMĚRNĚ nerozbaluje sama a nabízí nejdřív jen jazyk zvolené země, `CountryInfo.defaultLocale`);
  do serveru se z ní posílá jen to, co uživatel změnil (`changedNames`), protože poslat zpátky
  nezměněnou hodnotu z OFF by znamenalo zapsat cizí data do `core.product_name` (ODbL). Pořadí
  vrstev a fallback napříč jazyky: `docs/lokalizace.md`, „Název zboží po jazycích".
- **Pole „Název" je nepovinné, když má zboží název v jiném jazyce** (OFF nebo sekce jiných
  jazyků). Co se odešle, rozhoduje VÝHRADNĚ `resolvePrimaryName` a nikdy přímo `name`.
  Prázdné pole u OFF cesty pošle `name = null` (prázdný řetězec `""` by server vzal jako
  vlastní název). Bez OFF se primárním stane cizí jazyk, `nameLang` je pak TEN jazyk a z
  `names` se vyřadí (`changedNames(…, primary.nameLang)`). Bere se jen název, který uživatel
  sám zadal nebo změnil (`source` = `sourceNames`). Když kód po skenu smaže, ukládá se přes
  `createProduct` a nezměněný název z OFF by jinak skončil v `core.product` (ODbL). Tlačítko „Převzít název" je
  výslovná akce uživatele, takže tu neplatí zákaz předvyplnění — jenže převzatý název z OFF
  BEZ ÚPRAVY není vlastní (`isUnchangedCopy` v `resolvePrimaryName` ho bere jako prázdné pole).
  U úpravy existujícího zboží se pole, které už název mělo, vyprázdnit nesmí (`hasEnoughName`);
  úprava bez načteného zboží (`editDefaults == null`) nejde uložit vůbec.
- **Upozornění pod polem „Název" se bere VÝHRADNĚ z `nameHint`**, ze stejné podmínky jako
  validace (`hasEnoughName`). Text „nepovinné" odvozený z vlastní podmínky se rozejde
  s validací a formulář pak tvrdí „nepovinné", ale nejde uložit.
- **Opakovaný sken na mobilu** (`applyOffCandidate`): rozepsané názvy jiných jazyků přežijí
  jen ty, které uživatel změnil oproti PŘEDCHOZÍMU `sourceNames` (`userOwnNames`). Nezměněný
  název kandidáta A by proti zdroji kandidáta B vypadal jako ručně zadaný a uložil se k B.
  Totéž platí pro samotné pole „Název" na webu i mobilu (`nameAfterOffCandidate`): nezměněný
  název předchozího kandidáta (jeho název v jazyce appky i převzatý cizí) se nahradí názvem
  nového, nebo vyprázdní — `nameTouched` sám o vlastním názvu nerozhoduje, „Převzít" ho nastaví.
