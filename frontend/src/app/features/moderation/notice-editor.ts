import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, Subscription, switchMap } from 'rxjs';
import { ModerationNotice } from '../../models/catalog';
import { ErrorCode, NoticeKind, NoticeSeverity, NoticeStatus } from '../../models/generated/enums';
import { isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { AVAILABLE_LANGS, INTL_TAGS, LanguageService } from '../../services/language-service';
import { ModerationService } from '../../services/moderation-service';
import {
  ERROR_CODE_KEYS,
  NOTICE_KIND_KEYS,
  NOTICE_ORIGIN_KEYS,
  NOTICE_SENTIMENT_KEYS,
  NOTICE_SEVERITY_KEYS,
  NOTICE_STATUS_KEYS,
} from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { languageName, regionName } from '../../shared/notice-display';
import { fromIsoDate, toIsoDate } from '../../shared/price-rows';
import {
  NOTICE_BODY_MAX,
  NOTICE_KIND_GROUPS,
  NOTICE_KIND_SENTIMENT,
  NOTICE_TITLE_MAX,
  NoticeForm,
  NoticeTranslationDraft,
  allowedSeverities,
  buildNoticeInput,
  emptyNoticeForm,
  formFingerprint,
  hasConfirmedLink,
  incompleteTranslations,
  isHttpUrl,
  isReadOnlyStatus,
  linkProblems,
  missingTranslationLangs,
  noticeFormFromNotice,
  publishProblems,
  publishedSaveProblems,
  saveProblems,
  sentimentTagColor,
  shouldApplyDefaultValidUntil,
  unconfirmedLinkCount,
  withKind,
} from './notice-rules';
import { NoticeLinks } from './notice-links';

/** Akce, po které editor skončí — fronta ukáže hlášku a upozornění v ní změní stav. */
export type NoticeEditorDone = 'published' | 'rejected' | 'withdrawn';

type Busy = 'save' | 'publish' | 'reject' | 'withdraw';

/**
 * Editor upozornění ke zboží (docs/upozorneni.md, „Moderace") v modálním okně — druh,
 * závažnost, text a jeho překlady, zdroj, platnost, poznámka k ověření a vazby na zboží
 * a řetězce.
 *
 * Zásady, které z kódu nejsou vidět:
 * - **Agent navrhuje, sám rozhoduje jen u úředního zdroje.** Nález z úředního zdroje zveřejní
 *   sám (`autoPublished`) a propojí ho jen při přesné shodě EANu; ostatní vazby přicházejí
 *   nepotvrzené. Uživatelé uvidí jen potvrzené — nepotvrzená zůstane návrhem i po zveřejnění
 *   (fronta navržených vazeb), takže ji jde potvrdit i u zveřejněného upozornění. Vazba
 *   přidaná moderátorem je potvrzená rovnou — vybral ji člověk.
 * - **Úřední nález jde zveřejnit i bez vazby** (`official`) — ukáže se v přehledu upozornění.
 * - **Překlady se posílají jen změněné** (`buildNoticeInput`), ať nezměněný strojový překlad
 *   zůstane označený jako strojový.
 * - **Raději žádná vazba než špatná** — vazby a hledání zboží z katalogu jsou v `NoticeLinks`.
 * - **Konec platnosti se předvyplňuje** podle druhu (`noticeDefaultValidUntil`), ale jen dokud
 *   ho moderátor ručně nezměnil — viz `shouldApplyDefaultValidUntil`.
 */
@Component({
  selector: 'app-notice-editor',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzTagModule,
    NoticeLinks,
  ],
  providers: [provideTranslocoScope('moderation')],
  templateUrl: './notice-editor.html',
  styleUrl: './notice-editor.css',
})
export class NoticeEditor implements OnInit {
  private readonly moderationService = inject(ModerationService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  protected readonly format = inject(FormatService);

  /** Upravované upozornění; `null` = nové (ruční založení moderátorem). */
  readonly notice = input<ModerationNotice | null>(null);
  readonly closed = output<void>();
  /** Uloženo — editor zůstává otevřený, fronta se má obnovit. */
  readonly saved = output<ModerationNotice>();
  readonly done = output<NoticeEditorDone>();

  protected readonly kindGroups = NOTICE_KIND_GROUPS;
  protected readonly kindKeys = NOTICE_KIND_KEYS;
  protected readonly sentimentKeys = NOTICE_SENTIMENT_KEYS;
  protected readonly severityKeys = NOTICE_SEVERITY_KEYS;
  protected readonly statusKeys = NOTICE_STATUS_KEYS;
  protected readonly originKeys = NOTICE_ORIGIN_KEYS;
  protected readonly tagColor = sentimentTagColor;
  protected readonly titleMax = NOTICE_TITLE_MAX;
  protected readonly bodyMax = NOTICE_BODY_MAX;
  protected readonly draftStatus = NoticeStatus.Draft;
  protected readonly publishedStatus = NoticeStatus.Published;
  protected readonly highSeverity = NoticeSeverity.High;
  protected readonly allSeverities: readonly NoticeSeverity[] = [
    NoticeSeverity.Info,
    NoticeSeverity.High,
  ];

  /** Poslední stav ze serveru — `null`, dokud nové upozornění není uložené. */
  protected readonly current = signal<ModerationNotice | null>(null);
  protected readonly form = signal<NoticeForm>(emptyNoticeForm(toIsoDate(new Date())));
  private readonly baseline = signal('');
  /** Překlady z posledního uložení — posílají se jen změněné (`buildNoticeInput`). */
  private readonly storedTranslations = signal<NoticeTranslationDraft[] | null>(null);

  protected readonly status = computed(() => this.current()?.status ?? NoticeStatus.Draft);
  protected readonly readOnly = computed(() => isReadOnlyStatus(this.current()?.status ?? null));
  protected readonly dirty = computed(() => formFingerprint(this.form()) !== this.baseline());
  protected readonly sentiment = computed(() => {
    const kind = this.form().kind;
    return kind ? NOTICE_KIND_SENTIMENT[kind] : null;
  });
  protected readonly severities = computed(() => allowedSeverities(this.form().kind));
  protected readonly saveBlockers = computed(() => saveProblems(this.form()));
  protected readonly publishBlockers = computed(() =>
    publishProblems(this.form(), toIsoDate(new Date())),
  );
  protected readonly unconfirmed = computed(() => unconfirmedLinkCount(this.form().links));
  /** Úřední nález bez potvrzené vazby — zveřejnit jde, ukáže se ale jen v přehledu. */
  protected readonly unlinkedOfficial = computed(
    () => this.form().official && !hasConfirmedLink(this.form().links),
  );
  /**
   * Jazyk titulku a textu výš (`ModerationNotice.lang`); nové upozornění server zakládá
   * česky. Překlady jsou do ostatních jazyků appky.
   */
  protected readonly primaryLang = computed(() => this.current()?.lang ?? 'cs');
  protected readonly translationLangs = computed(() =>
    missingTranslationLangs(AVAILABLE_LANGS, this.primaryLang(), this.form().translations),
  );
  protected readonly incompleteLangs = computed(() =>
    incompleteTranslations(this.form().translations),
  );
  protected readonly sourceLink = computed(() => {
    const url = this.form().sourceUrl.trim();
    return isHttpUrl(url) ? url : null;
  });
  protected readonly sourceInvalid = computed(() => {
    const url = this.form().sourceUrl.trim();
    return url !== '' && !isHttpUrl(url);
  });
  protected readonly titleLength = computed(() => this.form().title.trim().length);
  protected readonly bodyLength = computed(() => this.form().body.trim().length);
  /** Dvě vazby se stejným zbožím a řetězcem — server by druhou tiše zahodil i se šarží. */
  protected readonly hasDuplicateLinks = computed(
    () => linkProblems(this.form().links).duplicate.size > 0,
  );
  /**
   * Co brání uložení. Zveřejněné upozornění server ukládá se stejnými podmínkami jako při
   * zveřejnění (`validateContent(…, true)`, potvrzená vazba) — kromě prošlé platnosti, kterou
   * moderátor neměnil (`publishedSaveProblems`). U návrhu stačí základní kontrola.
   */
  protected readonly saveIssues = computed(() =>
    this.status() === NoticeStatus.Published
      ? [
          ...this.saveBlockers(),
          ...publishedSaveProblems(this.form(), toIsoDate(new Date()), {
            validFrom: this.current()?.validFrom ?? null,
            validUntil: this.current()?.validUntil ?? null,
          }),
        ]
      : this.saveBlockers(),
  );
  /** Co ještě chybí ke zveřejnění návrhu — uložit ho jde i bez toho. */
  protected readonly publishIssues = computed(() =>
    this.status() === NoticeStatus.Draft ? this.publishBlockers() : [],
  );
  /** Uložit jde jen s druhem a bez problému, který by server odmítl. */
  protected readonly canSave = computed(
    () =>
      !this.readOnly() &&
      this.form().kind !== null &&
      this.saveIssues().length === 0 &&
      !this.hasDuplicateLinks() &&
      this.incompleteLangs().length === 0,
  );
  protected readonly canPublish = computed(
    () => this.canSave() && this.publishBlockers().length === 0,
  );

  protected readonly busy = signal<Busy | null>(null);
  /**
   * Pole jdou upravit, jen když neběží požadavek. Odpověď na uložení formulář přepíše
   * (`reset`), takže změna napsaná během ní by tiše zmizela — a zveřejnění by zveřejnilo
   * stav z kliknutí, ne ten, který moderátor vidí.
   */
  protected readonly locked = computed(() => this.readOnly() || this.busy() !== null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly savedNote = signal(false);
  /** Zavření s neuloženými změnami se nejdřív zeptá (křížek, Esc i klik vedle okna). */
  protected readonly confirmDiscard = signal(false);
  protected readonly withdrawOpen = signal(false);
  protected readonly withdrawReason = signal('');

  /** Konec platnosti je předvyplněný (a smí se přepsat při změně druhu nebo začátku). */
  private readonly validUntilAuto = signal(false);
  private prefillSubscription: Subscription | null = null;

  private readonly dateCache = new Map<string, Date>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.prefillSubscription?.unsubscribe());
  }

  ngOnInit(): void {
    const notice = this.notice();
    if (notice) {
      this.reset(notice);
      this.detectAutoValidUntil(notice);
    } else {
      this.baseline.set(formFingerprint(this.form()));
      this.validUntilAuto.set(true);
    }
  }

  // --- pole formuláře

  protected patch(changes: Partial<NoticeForm>): void {
    if (this.busy()) return;
    this.form.update((form) => ({ ...form, ...changes }));
    this.savedNote.set(false);
  }

  protected onKindChange(kind: NoticeKind): void {
    if (this.busy()) return;
    this.form.update((form) => withKind(form, kind));
    this.savedNote.set(false);
    this.prefillValidUntil();
  }

  protected onValidFromChange(date: Date | null): void {
    this.patch({ validFrom: date ? toIsoDate(date) : null });
    this.prefillValidUntil();
  }

  /** Ruční změna konce platnosti — od teď ho předvyplnění nepřepíše. */
  protected onValidUntilChange(date: Date | null): void {
    this.validUntilAuto.set(false);
    this.prefillSubscription?.unsubscribe();
    this.patch({ validUntil: date ? toIsoDate(date) : null });
  }

  protected onSourcePublishedAtChange(date: Date | null): void {
    this.patch({ sourcePublishedAt: date ? toIsoDate(date) : null });
  }

  /**
   * `nz-date-picker` chce `Date`, formulář drží ISO den. Cache drží STEJNOU referenci pro
   * stejný den — nový objekt v každém cyklu by NgModel bral jako změnu a otevřený kalendář by
   * se zacyklil (podrobně `shared/price-entry-form.ts`, `toDate`).
   */
  protected toDate(iso: string | null): Date | null {
    if (iso == null) return null;
    let date = this.dateCache.get(iso);
    if (!date) {
      date = fromIsoDate(iso)!;
      this.dateCache.set(iso, date);
    }
    return date;
  }

  /** Konec platnosti nesmí být před začátkem (`NOTICE_VALIDITY_INVALID`). */
  protected readonly isBeforeValidFrom = (date: Date): boolean => {
    const from = this.form().validFrom;
    return from !== null && toIsoDate(date) < from;
  };

  // --- překlady shrnutí

  /** Úprava překladu — server ho po změně textu přestane značit jako strojový, editor taky. */
  protected updateTranslation(lang: string, changes: Partial<NoticeTranslationDraft>): void {
    this.patch({
      translations: this.form().translations.map((translation) =>
        translation.lang === lang
          ? { ...translation, ...changes, machineTranslated: false }
          : translation,
      ),
    });
  }

  protected addTranslation(lang: string): void {
    this.patch({
      translations: [
        ...this.form().translations,
        { lang, title: '', body: '', machineTranslated: false },
      ],
    });
  }

  protected removeTranslation(lang: string): void {
    this.patch({
      translations: this.form().translations.filter((translation) => translation.lang !== lang),
    });
  }

  /** Název jazyka v jazyce appky — `Intl.DisplayNames`, vlastní překlady jazyků appka nemá. */
  protected langName(code: string | null | undefined): string {
    return code ? languageName(code, INTL_TAGS[this.language.lang()]) : '';
  }

  /** Název země zdroje; EU má vlastní překlad. */
  protected countryName(code: string): string {
    return (
      regionName(code, INTL_TAGS[this.language.lang()]) ??
      this.transloco.translate('notice.countryEu')
    );
  }

  protected translationLength(value: string): number {
    return value.trim().length;
  }

  // --- předvyplnění platnosti

  private prefillValidUntil(): void {
    const { kind, validFrom } = this.form();
    if (!kind || !this.validUntilAuto()) return;
    this.prefillSubscription?.unsubscribe();
    this.prefillSubscription = this.moderationService
      .noticeDefaultValidUntil(kind, validFrom)
      .subscribe({
        next: (day) => {
          const form = this.form();
          const state = { auto: this.validUntilAuto(), kind: form.kind, validFrom: form.validFrom };
          if (shouldApplyDefaultValidUntil(state, { kind, validFrom })) {
            this.form.update((current) => ({ ...current, validUntil: day ?? null }));
          }
        },
        // Jen předvyplnění — bez něj zůstane pole, jak je, a moderátor ho vyplní sám.
        error: () => {},
      });
  }

  /**
   * U uloženého upozornění se předvyplnění nesmí plést do ruční volby — konec platnosti se
   * bere jako předvyplněný, jen když se rovná výchozí hodnotě pro uložený druh a začátek
   * (typicky návrh agenta). Než server odpoví, platí opatrnější varianta „ručně".
   */
  private detectAutoValidUntil(notice: ModerationNotice): void {
    this.validUntilAuto.set(false);
    this.prefillSubscription = this.moderationService
      .noticeDefaultValidUntil(notice.kind, notice.validFrom)
      .subscribe({
        next: (day) => {
          const form = this.form();
          if (form.kind === notice.kind && form.validFrom === notice.validFrom) {
            this.validUntilAuto.set((day ?? null) === form.validUntil);
          }
        },
        error: () => {},
      });
  }

  // --- akce

  protected errorText(code: ErrorCode): string {
    const params =
      code === ErrorCode.NoticeTitleTooLong
        ? { p0: NOTICE_TITLE_MAX }
        : code === ErrorCode.NoticeBodyTooLong
          ? { p0: NOTICE_BODY_MAX }
          : {};
    return this.transloco.translate(ERROR_CODE_KEYS[code], params);
  }

  protected save(): void {
    const save$ = this.save$();
    if (!save$) return;
    this.run('save', save$, (notice) => {
      this.reset(notice);
      this.savedNote.set(true);
      this.saved.emit(notice);
    });
  }

  /** Zveřejnění nejdřív uloží rozpracované změny — zveřejní se to, co moderátor vidí. */
  protected publish(): void {
    const save$ = this.save$();
    if (!save$) return;
    this.run(
      'publish',
      save$.pipe(
        switchMap((saved) => {
          // Uložení samo o sobě proběhlo — kdyby zveřejnění selhalo, editor drží uložený stav.
          this.reset(saved);
          this.saved.emit(saved);
          return this.moderationService.publishNotice(saved.id);
        }),
      ),
      () => this.done.emit('published'),
    );
  }

  protected reject(): void {
    const id = this.current()?.id;
    if (!id) return;
    this.run('reject', this.moderationService.rejectNotice(id), () => this.done.emit('rejected'));
  }

  protected openWithdraw(): void {
    this.withdrawReason.set('');
    this.withdrawOpen.set(true);
  }

  protected withdraw(): void {
    const id = this.current()?.id;
    const reason = this.withdrawReason().trim();
    if (!id || !reason) return;
    this.run('withdraw', this.moderationService.withdrawNotice(id, reason), () =>
      this.done.emit('withdrawn'),
    );
  }

  protected requestClose(): void {
    if (this.busy()) return;
    if (this.dirty() && !this.readOnly()) {
      this.confirmDiscard.set(true);
      return;
    }
    this.closed.emit();
  }

  protected discard(): void {
    this.closed.emit();
  }

  private save$(): Observable<ModerationNotice> | null {
    if (!this.canSave()) return null;
    const input = buildNoticeInput(this.form(), this.storedTranslations());
    return input ? this.moderationService.saveNotice(input) : null;
  }

  private run(
    action: Busy,
    request: Observable<ModerationNotice>,
    onSuccess: (notice: ModerationNotice) => void,
  ): void {
    this.busy.set(action);
    this.actionError.set(null);
    this.savedNote.set(false);
    this.confirmDiscard.set(false);
    request.subscribe({
      next: (notice) => {
        this.busy.set(null);
        onSuccess(notice);
      },
      error: (err: unknown) => {
        this.busy.set(null);
        this.actionError.set(
          isNetworkError(err)
            ? this.transloco.translate('moderation.notices.actions.offline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  private reset(notice: ModerationNotice): void {
    this.current.set(notice);
    const form = noticeFormFromNotice(notice);
    this.form.set(form);
    this.baseline.set(formFingerprint(form));
    this.storedTranslations.set(form.translations);
    this.withdrawOpen.set(false);
  }
}
