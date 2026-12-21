---
paths:
  - "backend/src/main/java/cz/kvalitacena/security/**"
  - "backend/src/main/java/**/*Auth*"
  - "backend/src/main/java/**/*Token*"
  - "frontend/src/app/services/auth*"
  - "frontend/src/app/**/*interceptor*"
  - "mobile/app/src/main/java/cz/kvalitacena/auth/**"
  - "mobile/app/src/main/java/cz/kvalitacena/network/**"
---

# Pasti: přihlášení a tokeny

- **Prošlý access token není chyba, kterou by šlo počkat** — `JwtAuthenticationFilter` ho mlčky
  zahodí a request doběhne jako ANONYMNÍ (HTTP 200, žádné `errors`), takže dotaz s anonymní
  variantou (`me` vrátí `null`, hledání zamlčí vlastní DRAFTy, graf zkrátí okno) vypadá jako
  normální odpověď a reaktivní obnova na `classification: UNAUTHORIZED` se na něm NIKDY nechytí.
  Token se proto hlídá podle expirace (`TokenResponse.expiresInSec`) a pro request se bere
  VÝHRADNĚ přes `AuthRepository.validAccessToken` (mobil) / `AuthService.validAccessToken`
  (web) — nikdy ne z uloženého pole. Obnova smí běžet jen jedna naráz (refresh token rotuje,
  souběžné použití mimo 30s grace okno revokuje celou rodinu tokenů) a session ruší jen HTTP
  401, ne výpadek sítě. Podrobně `docs/soukromi.md`, „Passwordless auth".
- **Stav přihlášení na mobilu je `AuthRepository.isLoggedIn`, ne přítomnost access tokenu** —
  ten po startu procesu chybí, dokud nedoběhne obnova, takže by appka přihlášenému ukázala
  přihlašovací formulář. Zdroj pravdy je uložený refresh token.
- **Obnova tokenu na webu může vrátit JINÝ účet** — refresh cookie sdílí všechny záložky, takže
  po přihlášení někoho jiného v druhé záložce si ho první převezme až s obnovou. `AuthService`
  proto požadavek rozjetý pod původním účtem ukončí (`AccountChangedError`) a odpověď na obnovu
  z doby před odhlášením zahodí. Stránka, která drží data nebo formulář účtu, je navíc musí
  zahodit sama přes `onAccountChange` (`shared/account-change.ts`) — a pozor, navigace na adresu,
  na které už uživatel je, komponentu nezahodí.
