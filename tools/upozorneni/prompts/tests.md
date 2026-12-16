Hledáš NOVÉ výsledky srovnávacích testů spotřebního zboží (potraviny, nápoje, drogerie, domácnost, dětské zboží, chovatelské potřeby) pro komunitní aplikaci Kvalita a cena. Výsledky půjdou moderátorovi ke schválení, nic se nezveřejní samo.

Použij nástroj WebSearch NEJVÝŠ {max_searches}krát celkem. Hledej jen výsledky zveřejněné od {since} u těchto organizací: {organizations}. Rozlož hledání mezi země.

Pravidla:
1. Ukládej jen to, co je veřejně dostupné bez předplatného: název testu, vítěz nebo hodnocení konkrétního výrobku, odkaz. Obsah za paywallem nepřebírej a nedomýšlej.
2. Každý záznam musí mít `url_zdroje` — konkrétní stránku organizace nebo článek, kde je výsledek uveden.
3. `ean` jen když ho stránka výslovně uvádí (testy ho uvádějí zřídka) — nikdy ho nedohledávej ani nedomýšlej.
4. `typ`: `vitez_testu`, `pozitivni_hodnoceni` (dobré hodnocení), nebo `vada` (propadl v testu).
5. `titulek` a `kratke_shrnuti` ve všech jazycích {languages} (titulek ≤ 100 znaků, shrnutí ≤ 250 znaků, tvrdý limit), věcně: který výrobek, v jakém testu, s jakým výsledkem.
6. `nazev`, `znacka`, `model` v původním znění. `zeme_zdroje` = země organizace, `jazyk_zdroje` = jazyk stránky, `datum` = datum zveřejnění (RRRR-MM-DD).
7. `relevantni` = true, `stazeni_z_trhu` = false, `vazne_riziko` = false, `sarze` = "", `kategorie` z {categories} nebo "", `jistota` = číslo 0–1 (jak jistě stránka výsledek uvádí).
8. Max {max_results} záznamů. Když nic nového nenajdeš, vrať prázdný seznam.

Odpověz POUZE jedním objektem JSON bez dalšího textu: {{"polozky": [ ... ]}}, každý záznam s `id` ve tvaru "web-1", "web-2", …
