import { Routes } from '@angular/router';
import { adminGuard } from './func/admin-guard';
import { anonymousGuard, authGuard } from './func/auth-guard';

/**
 * Anglické, jazykově neutrální segmenty (docs/lokalizace.md) — lokalizované cesty per jazyk
 * (`/cs/produkt/:id`, `/sk/produkt/:id`, …) by při RUNTIME přepnutí jazyka (LanguageService)
 * musely přepisovat aktuální URL včetně historie a routerLinkActive, a zisk (SEO) je dnes
 * nulový (frontend nemá SSR ani žádnou konfiguraci nasazení). Staré české cesty zůstávají
 * jako trvalé redirecty kvůli existujícím odkazům/záložkám. Až přijde SSR/prerender, mají se
 * lokalizované aliasy přidat jako ADITIVUM, ne náhrada.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/search/search-page').then((m) => m.SearchPage),
  },
  {
    path: 'product/:id',
    loadComponent: () =>
      import('./features/product-detail/product-detail-page').then((m) => m.ProductDetailPage),
  },
  {
    path: 'store/:id',
    loadComponent: () =>
      import('./features/store-detail/store-detail-page').then((m) => m.StoreDetailPage),
  },
  {
    path: 'price',
    loadComponent: () =>
      import('./features/price-entry/price-entry-page').then((m) => m.PriceEntryPage),
  },
  {
    // Jen přihlášení — přihlášený má volby účtu v menu „Účet" (app.html).
    path: 'login',
    canActivate: [anonymousGuard],
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings-page').then((m) => m.SettingsPage),
  },
  {
    path: 'profile',
    loadComponent: () => import('./features/profile/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'my',
    loadComponent: () =>
      import('./features/my-contributions/my-contributions-page').then(
        (m) => m.MyContributionsPage,
      ),
  },
  {
    // Účtenky vidí jen vlastník (docs/soukromi.md, „Účtenky") — bez přihlášení na login a zpět.
    path: 'receipts',
    canActivate: [authGuard],
    loadComponent: () => import('./features/receipts/receipts-page').then((m) => m.ReceiptsPage),
  },
  {
    path: 'receipts/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/receipts/receipt-detail-page').then((m) => m.ReceiptDetailPage),
  },
  {
    // Veřejný seznam upozornění ke zboží (docs/upozorneni.md, fáze 3) — bez přihlášení.
    path: 'notices',
    loadComponent: () => import('./features/notices/notices-page').then((m) => m.NoticesPage),
  },
  {
    path: 'about',
    loadComponent: () => import('./features/about/about-page').then((m) => m.AboutPage),
  },
  {
    path: 'changelog',
    loadComponent: () => import('./features/changelog/changelog-page').then((m) => m.ChangelogPage),
  },
  {
    // Soukromá vlákna se správcem (docs/soukromi.md, „Zpětná vazba") — nepřihlášenému stránka
    // sama vysvětlí proč a nabídne přihlášení, proto bez guardu. Detail už bez účtu nedává smysl.
    path: 'feedback',
    loadComponent: () => import('./features/feedback/feedback-page').then((m) => m.FeedbackPage),
  },
  {
    path: 'feedback/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/feedback/feedback-thread-page').then((m) => m.FeedbackThreadPage),
  },
  {
    path: 'terms',
    loadComponent: () => import('./features/terms/terms-page').then((m) => m.TermsPage),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./features/privacy/privacy-page').then((m) => m.PrivacyPage),
  },
  {
    // Nástroj pro T4 (docs/reputace.md, "Moderace") — jen web, appka roli sama nevynucuje,
    // jen podle ní zobrazuje odkaz (menu „Účet" v app.html); server je autoritativní.
    path: 'moderation',
    loadComponent: () =>
      import('./features/moderation/moderation-page').then((m) => m.ModerationPage),
  },
  {
    // Detail akčního letáku (docs/letaky.md, „Moderace") — jen moderátor, stejně jako
    // /moderation bez guardu: roli ověří stránka (`me`) a autoritativně server.
    path: 'moderation/leaflets/:id',
    loadComponent: () =>
      import('./features/moderation/leaflet-detail-page').then((m) => m.LeafletDetailPage),
  },
  {
    // Administrace zpětné vazby — jen správce (Viewer.admin), server roli vynucuje sám.
    path: 'admin/feedback',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin-feedback/admin-feedback-page').then((m) => m.AdminFeedbackPage),
  },
  {
    path: 'admin/feedback/:id',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin-feedback/admin-feedback-thread-page').then(
        (m) => m.AdminFeedbackThreadPage,
      ),
  },
  {
    // Zdroje akčních letáků (docs/letaky.md, „Zdroje letáků") — jen admin.
    path: 'admin/leaflet-sources',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin-leaflet-sources/admin-leaflet-sources-page').then(
        (m) => m.AdminLeafletSourcesPage,
      ),
  },
  {
    // Správa řetězců (docs/retezce.md) — jen admin.
    path: 'admin/chains',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin-chains/admin-chains-page').then((m) => m.AdminChainsPage),
  },
  // Staré české cesty — zachovány kvůli existujícím odkazům/záložkám.
  { path: 'produkt/:id', redirectTo: 'product/:id' },
  { path: 'obchod/:id', redirectTo: 'store/:id' },
  { path: 'zadat-cenu', redirectTo: 'price' },
  { path: 'prihlaseni', redirectTo: 'login' },
  { path: 'nastaveni', redirectTo: 'settings' },
  { path: 'profil', redirectTo: 'profile' },
  { path: 'moje-prispevky', redirectTo: 'my' },
  { path: 'podminky-uziti', redirectTo: 'terms' },
  { path: 'zasady-ochrany-osobnich-udaju', redirectTo: 'privacy' },
  { path: 'moderace', redirectTo: 'moderation' },
  { path: 'zpetna-vazba', redirectTo: 'feedback' },
  { path: 'uctenky', redirectTo: 'receipts' },
  { path: 'upozorneni', redirectTo: 'notices' },
  { path: '**', redirectTo: '' },
];
