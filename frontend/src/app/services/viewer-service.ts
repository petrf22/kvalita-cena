import { Injectable, inject } from '@angular/core';
import { map, of, switchMap } from 'rxjs';
import { AuthService } from './auth-service';
import { GraphQlService } from './graphql-service';
import { graphql } from '../models/generated';
import type { UpdateProfileInput } from '../models/generated/graphql';

@Injectable({ providedIn: 'root' })
export class ViewerService {
  private readonly graphQl = inject(GraphQlService);
  private readonly auth = inject(AuthService);

  /**
   * Veřejná identita přihlášeného uživatele — null pro anonyma.
   *
   * `me` je jediný dotaz, kde odmítnutý token NENÍ k rozeznání od anonyma: server vrátí prostě
   * `null` bez `errors` (`ViewerGraphQlController.me`), takže obecná recovery v `GraphQlService`
   * se na něm nikdy nechytí. Když jsme se ptali S tokenem a přišlo `null`, token tedy server
   * neuznal — jednou zkusíme obnovu a dotaz zopakujeme; když je `null` i podruhé, session je
   * opravdu pryč a `recoverFromUnauthorized` ji už zrušila. Mobilní protějšek:
   * `GraphQlClient.me()`.
   */
  me() {
    const document = graphql(`
      query Me {
        me {
          publicHandle
          displayName
          createdAt
          trusted
          moderator
          admin
          locale
          country
          profile {
            ...ProfileFields
          }
        }
      }
    `);
    const query = () => this.graphQl.execute(document).pipe(map((data) => data.me));
    // `validAccessToken()` tady, ne čtení signálu — jinak by `usedToken` nebyl ten, se kterým
    // se šlo na server, a `recoverFromUnauthorized` by obnovu omylem přeskočila (viz tam).
    return this.auth.validAccessToken().pipe(
      switchMap((usedToken) =>
        query().pipe(
          switchMap((viewer) => {
            if (viewer || usedToken === null) return of(viewer);
            return this.auth
              .recoverFromUnauthorized(usedToken)
              .pipe(switchMap((recovered) => (recovered ? query() : of(null))));
          }),
        ),
      ),
    );
  }

  /**
   * Uloží preferovaný jazyk (a volitelně zemi) na server — VÝHRADNĚ pro asynchronní výstup
   * (OTP e-mail, později notifikace), viz LanguageService a docs/lokalizace.md. Synchronní
   * odpovědi API se řídí hlavičkou Accept-Language, ne touhle hodnotou.
   */
  setLocale(locale: string, country?: string) {
    return this.saveLocale({ locale, country });
  }

  private saveLocale(variables: { locale: string; country?: string; initialCountry?: string }) {
    const document = graphql(`
      mutation SetLocale($locale: String!, $country: String, $initialCountry: String) {
        setLocale(locale: $locale, country: $country, initialCountry: $initialCountry) {
          country
        }
      }
    `);
    return this.graphQl.execute(document, variables).pipe(map((data) => data.setLocale));
  }

  /** Výchozí země účtu, který žádnou nemá. Vrací skutečnou zemi — mohlo ji mezitím zapsat jiné zařízení. */
  initializeCountry(locale: string, initialCountry: string) {
    return this.saveLocale({ locale, initialCountry });
  }

  /**
   * Jméno, příjmení, přezdívka, telefon, kontaktní e-mail a viditelnost (docs/soukromi.md,
   * "Profil uživatele a viditelnost"). Avatar se nahrává přes REST (MediaService.uploadAvatar),
   * tahle mutace ho jen umí smazat (viz deleteAvatar).
   */
  updateProfile(input: UpdateProfileInput) {
    const document = graphql(`
      mutation UpdateProfile($input: UpdateProfileInput!) {
        updateProfile(input: $input) {
          publicHandle
          displayName
          profile {
            ...ProfileFields
          }
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(map((data) => data.updateProfile));
  }

  /** Smazání avatara profilu. */
  deleteAvatar() {
    const document = graphql(`
      mutation DeleteAvatar {
        deleteAvatar {
          publicHandle
          displayName
          profile {
            ...ProfileFields
          }
        }
      }
    `);
    return this.graphQl.execute(document).pipe(map((data) => data.deleteAvatar));
  }
}
