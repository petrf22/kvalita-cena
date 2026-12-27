# CLAUDE.md — frontend

Konvence a příkazy specifické pro `frontend/` (Angular 22 + ng-zorro-antd). Vývojářský přehled
je v [`frontend/README.md`](README.md); cross-cutting pravidla (jazyk komentářů, licence
knihoven, architektura sdílená napříč aplikacemi) jsou v kořenovém
[`CLAUDE.md`](../CLAUDE.md).

## Příkazy

Vyžaduje Node ≥ 22.22.3 (Angular 22) — systémový Node je 22.17.0, starý na to. Aktivuj přes
nvm: `source ~/.nvm/nvm.sh && nvm use 24` (Node 24 je nainstalované vedle systémového, výchozí
Node se neměnil — viz `.bashrc`). `npm start` používá `proxy.conf.json`, který přeposílá
`/api` a `/graphql` na `localhost:8080`, takže backend musí běžet zároveň.

```bash
npm install
npm run codegen                      # typy z backend/.../schema.graphqls do models/generated/ (viz codegen.ts)
npx prettier --write src             # kontrola formátu není v CI, pusť ji před commitem
npm start                            # dev server na :4200 (s proxy na backend)
npm test                             # Vitest (Angular 22 default, ne Karma/Jasmine)
npm run build
```

`npm run codegen` spusť po každé změně `schema.graphqls` nebo dotazu v `graphql(...)` volání —
výstup v `src/app/models/generated/` se commituje, CI ho přegeneruje a shodí build, pokud se
rozejde (`git diff --exit-code`). Pozor na pořadí: `graphql(...)` matchuje dotaz na přesný
string zachycený při generování, takže Prettier (nebo jakákoli jiná změna whitespace uvnitř
těch template literálů) musí proběhnout **před** posledním `npm run codegen`, jinak typová
kontrola i běhový match spadnou.

`overrides["@angular/build"].vitest = "$vitest"` v `package.json` je tam kvůli `npm install`:
`@angular/build` deklaruje `peerOptional vitest@^4`, projekt jede na `vitest` 5 a bez override
padá instalace na `ERESOLVE` (`npm ci` z hotového lockfilu to nikdy nezkontroluje, takže se to
projeví až při přidávání knihovny). `$vitest` znamená „tu verzi, co má projekt v
`devDependencies`" — až `@angular/build` podporu `vitest` 5 doplní, override zmizí.

Rozpočet úvodního bundle v `angular.json` (varování 1,5 MB, chyba 2 MB) je posunutý
z výchozího 1 MB, protože ten nešel dodržet už v 0.9.0 (1,32 MB, ~240 kB gzip). Většinu tvoří
celé předkompilované CSS ng-zorro (~560 kB, i pro nepoužité komponenty), `@messageformat/core`
(~105 kB, potřeba hned při startu kvůli překladům) a mapa dokumentů z `graphql-codegen`
(~75 kB). Zmenšit to jde kompilací ng-zorro z LESS jen pro použité komponenty (~−27 % CSS),
zatím se to nevyplatilo. Když varování zase naskočí, nejdřív zjisti, co přibylo do úvodního
bundle (`npx ng build --stats-json`), ne rovnou posouvat limit. `leaflet` a
`@messageformat/core` jsou CommonJS a v `allowedCommonJsDependencies` jsou vědomě (při
přechodu na ESM verzi je odtamtud smaž). Lazy `import()` CommonJS knihovny má v produkčním buildu
jen `default` (`resolveLeaflet` v `shared/location-map.ts`) — typová kontrola ani testy to
neodhalí, takže takovou změnu vyzkoušej na produkčním buildu.

## Konvence

- Standalone komponenty, signály, bez state managementu, bez Apollo v runtime
  (`provideHttpClient` s funkcionálními interceptory, jeden POST `/graphql` v
  `services/graphql-service.ts`) — typy a tvary dotazů generuje `graphql-codegen` ze
  `schema.graphqls` do `src/app/models/generated/` (`npm run codegen`, commituje se), `graphql`
  balíček je tak jen build-time závislost, ne runtime; `LOCALE_ID: 'cs-CZ'`; Prettier
  `printWidth: 100`, `singleQuote: true`
- **Lokalizace** (`../docs/lokalizace.md`): nepoužívá `CurrencyPipe`/`DatePipe`/`DecimalPipe`
  (formátování jde přes `FormatService` nad `Intl.*`, protože `LOCALE_ID` se vyhodnocuje jen
  jednou při bootstrapu a měna přichází z dat, ne z locale); routy jsou anglické a jazykově
  neutrální, české cesty jsou jen redirecty; pole `ico` v GraphQL je název z historie (nese IČO
  i NIP), validace i popisek jdou per `country`
- **UI hodnoty** (rozestupy, velikosti písma, barvy) ber z `../docs/design.md` a tokenů
  `--kc-*` ve `src/styles.css` — ne z hlavy. Nová obrazovka musí obsloužit čtyři stavy:
  načítání, prázdný, chyba, offline
- Odsazení 2 mezery — viz `.editorconfig`
