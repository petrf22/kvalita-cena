import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { Subscription } from 'rxjs';
import { QuantityUnit } from '../../../models/generated/enums';
import type { ElectronicReceiptInput } from '../../../models/generated/graphql';
import { AuthService } from '../../../services/auth-service';
import { ConnectivityService, isNetworkError } from '../../../services/connectivity-service';
import { FormatService } from '../../../services/format-service';
import { ReceiptService } from '../../../services/receipt-service';
import { onAccountChange } from '../../../shared/account-change';
import { translateError } from '../../../shared/error-message';
import { parseElectronicReceipt } from './electronic-receipt';
import {
  ElectronicLine,
  ElectronicReceipt,
  ElectronicReceiptError,
  ElectronicReceiptProblem,
} from './electronic-receipt-model';
import { prefilledPurchaseDate, toElectronicReceiptInput } from './electronic-receipt-input';
import {
  PDF_MAX_BYTES,
  PdfReadError,
  PdfReadProblem,
  fileUploadId,
  loadPdfReader,
  readPdfText,
} from './pdf-text';

type Problem = PdfReadProblem | ElectronicReceiptProblem | 'reader' | 'accountChanged';

/**
 * E-účtenka z PDF: prohlížeč ji přečte, uživatel zkontroluje a na server odejde jen to, co je
 * ve formuláři (docs/soukromi.md, „Elektronická účtenka"). Nepřečtený doklad je chyba — nikdy
 * se místo toho neposílá soubor.
 *
 * Načtený nákup patří účtu, který ho načetl: při změně účtu (jiná záložka) se zahodí i s čekajícím
 * odesláním, jinak by se uložil pod cizí účet.
 *
 * Offline: čtení funguje, zkontrolovaná účtenka počká v paměti stránky a odešle se sama po
 * připojení, stejně jako u fotek (`ReceiptUpload`).
 */
@Component({
  selector: 'app-electronic-receipt-upload',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzIconModule,
    NzSpinModule,
  ],
  templateUrl: './electronic-receipt-upload.html',
  styleUrl: './electronic-receipt-upload.css',
})
export class ElectronicReceiptUpload {
  private readonly receiptService = inject(ReceiptService);
  private readonly transloco = inject(TranslocoService);
  private readonly auth = inject(AuthService);
  private readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  readonly uploaded = output<string>();
  readonly cancelled = output<void>();

  protected readonly reading = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  protected readonly receipt = signal<ElectronicReceipt | null>(null);
  protected readonly purchasedAt = signal<Date | null>(null);
  /** Indexy řádků, které uživatel nechal zaškrtnuté. */
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly waitingForNetwork = signal(false);

  protected readonly locked = computed(() => this.sending() || this.waitingForNetwork());
  protected readonly allSelected = computed(
    () => this.selected().size === (this.receipt()?.lines.length ?? 0),
  );
  protected readonly hasWeighed = computed(
    () => this.receipt()?.lines.some((line) => line.quantityUnit !== QuantityUnit.Pcs) ?? false,
  );
  /** Datum z dokladu je v budoucnosti a uživatel ho ještě neopravil. */
  protected readonly futureDate = computed(() => {
    const receipt = this.receipt();
    return receipt !== null && this.purchasedAt() === null && this.isFuture(receipt.purchasedAt)
      ? receipt.purchasedAt
      : null;
  });
  protected readonly blocker = computed(() => {
    if (this.selected().size === 0) return 'noneSelected';
    return this.purchasedAt() ? null : 'dateRequired';
  });

  private uploadId = '';
  /** Účet, který doklad načetl. */
  private owner: string | null = null;
  private submission: Subscription | null = null;
  private pending: ElectronicReceiptInput | null = null;

  constructor() {
    // Předem, ať čtení přežije výpadek připojení; případná chyba se ukáže až u souboru.
    loadPdfReader().catch(() => {});
    onAccountChange(() => this.discardForAccountChange());
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.pending) this.send(this.pending);
    });
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // stejný soubor půjde vybrat znovu
    if (!file || this.reading()) return;
    this.receipt.set(null);
    this.problem.set(null);
    this.sendError.set(null);
    this.reading.set(true);
    const owner = this.auth.accountUid();
    this.owner = owner;
    try {
      if (file.size > PDF_MAX_BYTES) throw new PdfReadError('tooLarge');
      const data = new Uint8Array(await file.arrayBuffer());
      // Otisk dřív než čtení — pdf.js si buffer předá workeru a tady by zůstal prázdný.
      const uploadId = await fileUploadId(data);
      const receipt = parseElectronicReceipt(await readPdfText(data));
      if (!this.ownedBy(owner)) {
        this.discardForAccountChange();
        return;
      }
      this.uploadId = uploadId;
      this.purchasedAt.set(prefilledPurchaseDate(receipt.purchasedAt, new Date()));
      this.selected.set(new Set(receipt.lines.keys()));
      this.receipt.set(receipt);
    } catch (err) {
      if (!this.ownedBy(owner)) {
        this.discardForAccountChange();
        return;
      }
      const known = err instanceof PdfReadError || err instanceof ElectronicReceiptError;
      this.problem.set(known ? err.problem : 'reader');
    } finally {
      this.reading.set(false);
    }
  }

  protected toggle(index: number, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  protected toggleAll(checked: boolean): void {
    this.selected.set(new Set(checked ? this.receipt()?.lines.keys() : []));
  }

  protected isFuture = (date: Date): boolean => date.getTime() > Date.now();

  /** „2 × 31,90 Kč" nebo „0,4541 kg × 57,89 Kč/kg". */
  protected lineDetail(line: ElectronicLine, currency: string): string {
    const price = this.format.receiptMoney(line.unitPrice, currency);
    if (line.quantityUnit === QuantityUnit.Pcs) return `${line.quantity} × ${price}`;
    const unit = line.quantityUnit === QuantityUnit.Kg ? 'kg' : 'l';
    return `${this.format.number(line.quantity, 4)} ${unit} × ${price}/${unit}`;
  }

  protected submit(): void {
    const receipt = this.receipt();
    const purchasedAt = this.purchasedAt();
    if (!receipt || !purchasedAt || this.blocker() || this.locked()) return;
    this.send(toElectronicReceiptInput(receipt, this.selected(), purchasedAt, this.uploadId));
  }

  protected cancelPending(): void {
    this.pending = null;
    this.waitingForNetwork.set(false);
  }

  private send(input: ElectronicReceiptInput): void {
    // Účet se mohl změnit těsně předtím, než změnu ohlásí onAccountChange. Výměnu až při obnově
    // tokenu uvnitř požadavku odmítne AuthService (AccountChangedError).
    if (!this.ownedBy(this.owner)) {
      this.discardForAccountChange();
      return;
    }
    this.sendError.set(null);
    if (!this.connectivity.online()) {
      this.queue(input);
      return;
    }
    this.pending = null;
    this.waitingForNetwork.set(false);
    this.sending.set(true);
    this.submission = this.receiptService.submitElectronic(input).subscribe({
      next: (id) => {
        this.sending.set(false);
        this.uploaded.emit(id);
      },
      error: (err: unknown) => {
        this.sending.set(false);
        if (isNetworkError(err)) this.queue(input);
        else this.sendError.set(translateError(err, this.transloco));
      },
    });
  }

  private ownedBy(owner: string | null): boolean {
    return owner !== null && this.owner === owner && this.auth.accountUid() === owner;
  }

  private discardForAccountChange(): void {
    const hadReceipt = this.receipt() !== null || this.reading();
    this.submission?.unsubscribe();
    this.submission = null;
    this.pending = null;
    this.owner = null;
    this.uploadId = '';
    this.receipt.set(null);
    this.purchasedAt.set(null);
    this.selected.set(new Set());
    this.sending.set(false);
    this.waitingForNetwork.set(false);
    this.sendError.set(null);
    if (hadReceipt) this.problem.set('accountChanged');
  }

  private queue(input: ElectronicReceiptInput): void {
    this.pending = input;
    this.waitingForNetwork.set(true);
  }
}
