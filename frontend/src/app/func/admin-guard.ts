import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth-service';
import { ViewerService } from '../services/viewer-service';

/**
 * Administrace zpětné vazby jen pro správce (`Viewer.admin`, oddělené od moderátora) —
 * nepřihlášeného pošle na přihlášení s návratem, přihlášeného ne-správce na úvod. Role se ptá
 * serveru (`me`), ne tokenu, a `ViewerService.me` si prošlý token sám obnoví.
 *
 * Guard jen ŘÍDÍ ZOBRAZENÍ, autoritativní je server (`FEEDBACK_REQUIRES_ADMIN`). Když se
 * na roli nejde zeptat (offline, výpadek), navigaci proto NEblokuje — stránka sama ukáže
 * offline nebo chybu se „Zkusit znovu", místo aby klik na odkaz tiše nic neudělal.
 */
export const adminGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const loginTree = () =>
    router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  if (!inject(AuthService).isLoggedIn()) return loginTree();
  return inject(ViewerService)
    .me()
    .pipe(
      map((viewer) => {
        if (viewer === null) return loginTree();
        return viewer.admin ? true : router.createUrlTree(['/']);
      }),
      catchError(() => of(true)),
    );
};
