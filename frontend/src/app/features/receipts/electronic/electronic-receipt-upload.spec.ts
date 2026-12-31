import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { NEVER, Observable, Subject } from 'rxjs';
import { AuthService } from '../../../services/auth-service';
import { ConnectivityService } from '../../../services/connectivity-service';
import { FormatService } from '../../../services/format-service';
import { ReceiptService } from '../../../services/receipt-service';
import { parseElectronicReceipt } from './electronic-receipt';
import { ElectronicReceiptUpload } from './electronic-receipt-upload';
import { ROHLIK_ITEMS } from './rohlik-fixture';

function setup(submit: () => Observable<string> = () => NEVER) {
  const accountUid = signal<string | null>('ucet-1');
  const online = signal(true);
  const reconnected$ = new Subject<void>();
  const submitElectronic = vi.fn(submit);
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { accountUid } },
      { provide: ConnectivityService, useValue: { online, reconnected$ } },
      { provide: ReceiptService, useValue: { submitElectronic } },
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: FormatService, useValue: {} },
    ],
  });
  TestBed.overrideComponent(ElectronicReceiptUpload, { set: { template: '', imports: [] } });
  const fixture = TestBed.createComponent(ElectronicReceiptUpload);
  const component = fixture.componentInstance;
  fixture.detectChanges();
  const loadReceipt = () => {
    const receipt = parseElectronicReceipt(ROHLIK_ITEMS);
    component['owner'] = accountUid();
    component['receipt'].set(receipt);
    component['purchasedAt'].set(receipt.purchasedAt);
    component['selected'].set(new Set(receipt.lines.keys()));
  };
  return { fixture, component, accountUid, online, reconnected$, submitElectronic, loadReceipt };
}

describe('ElectronicReceiptUpload — změna účtu', () => {
  it('zahodí načtený doklad a řekne proč', () => {
    const t = setup();
    t.loadReceipt();
    t.accountUid.set('ucet-2');
    t.fixture.detectChanges();
    expect(t.component['receipt']()).toBeNull();
    expect(t.component['selected']().size).toBe(0);
    expect(t.component['problem']()).toBe('accountChanged');
  });

  it('nepošle doklad ani dřív, než změnu ohlásí efekt', () => {
    const t = setup();
    t.loadReceipt();
    t.accountUid.set('ucet-2');
    t.component['submit']();
    expect(t.submitElectronic).not.toHaveBeenCalled();
    expect(t.component['receipt']()).toBeNull();
  });

  it('čekající odeslání po připojení pod jiným účtem neodejde', () => {
    const t = setup();
    t.loadReceipt();
    t.online.set(false);
    t.component['submit']();
    expect(t.component['waitingForNetwork']()).toBe(true);
    t.accountUid.set('ucet-2');
    t.online.set(true);
    t.reconnected$.next();
    expect(t.submitElectronic).not.toHaveBeenCalled();
    expect(t.component['waitingForNetwork']()).toBe(false);
  });

  it('odpověď na rozeslaný požadavek už novému účtu nic neotevře', () => {
    const response = new Subject<string>();
    const t = setup(() => response);
    const uploaded = vi.fn();
    t.component.uploaded.subscribe(uploaded);
    t.loadReceipt();
    t.component['submit']();
    t.accountUid.set('ucet-2');
    t.fixture.detectChanges();
    response.next('1');
    expect(uploaded).not.toHaveBeenCalled();
  });

  it('zahodí i soubor, který se při změně teprve čte', async () => {
    const t = setup();
    let finish!: (data: ArrayBuffer) => void;
    const file = { size: 3, arrayBuffer: () => new Promise((resolve) => (finish = resolve)) };
    const reading = t.component['onFileSelected']({
      target: { files: [file], value: '' },
    } as unknown as Event);
    t.accountUid.set('ucet-2');
    t.fixture.detectChanges();
    finish(new ArrayBuffer(3));
    await reading;
    expect(t.component['receipt']()).toBeNull();
    expect(t.component['problem']()).toBe('accountChanged');
  });

  it('beze změny účtu se odešle jednou', () => {
    const t = setup();
    t.loadReceipt();
    t.component['submit']();
    t.component['submit']();
    expect(t.submitElectronic).toHaveBeenCalledTimes(1);
  });
});
