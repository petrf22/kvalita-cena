---
paths:
  - "backend/src/main/java/**/*Review*"
  - "frontend/src/app/features/product-detail/**"
  - "mobile/app/src/main/java/cz/kvalitacena/ui/detail/**"
---

# Recenze: hvězdičky a text jsou jeden záznam, autor je první veřejně viditelný v API

`core.product_review` (přejmenováno z `product_quality_rating`, `docs/datovy-model.md`) nese
hvězdičky povinně a text recenze volitelně (max 1000 znaků) — jeden řádek, ne dvě entity. Text
vidí jen přihlášený (`docs/reputace.md`, T1) — `ProductReviewService.reviewsFor` to řeší
ořezáním v service (anonym dostane `loginRequired: true` a prázdné `items`, ale reálný
`totalCount`), ne filtrem v resolveru, stejný vzor jako `PriceHistoryService` u anonymního
okna grafu.

Recenze je **první veřejný typ v API, kde je autor vidět** (`ProductReview.authorPublicUid`/
`authorName`, vykreslené `PublicNameRenderer`) — na rozdíl od zbytku appky, kde se autor
objevuje jen v moderátorském pohledu (`docs/soukromi.md`, „Podepsaná recenze"). Jemnější
viditelnost `PUBLIC`/`GROUPS`/`PRIVATE` nad `ViewerContext` (`JPA Specification`, Hibernate
`@Filter` jako pojistka pro zapomenuté cesty, `DataLoader` s viewerem v cache klíči
`(productId, viewerId)`) zůstává plán pro další rozvoj — dává smysl až se skupinami důvěry,
zatím by neměla co rozlišovat nad dnešní binární přihlášený/anonym.

