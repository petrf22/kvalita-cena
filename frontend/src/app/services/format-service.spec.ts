import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { FormatService } from './format-service';
import { LanguageService } from './language-service';

/** Intl odděluje částku a měnu nedělitelnou mezerou. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('FormatService.receiptMoney', () => {
  let format: FormatService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: LanguageService, useValue: { lang: signal('cs') } }],
    });
    format = TestBed.inject(FormatService);
  });

  it('ukáže měnu účtenky a v závorce přepočet', () => {
    expect(plain(format.receiptMoney(13.89, 'EUR', { currency: 'CZK', rate: 24.3 }))).toBe(
      '13,89 € (337,53 Kč)',
    );
  });

  it('bez kurzu jen původní částka', () => {
    expect(plain(format.receiptMoney(13.89, 'EUR', null))).toBe('13,89 €');
  });

  it('neznámou měnu nevydává za koruny', () => {
    expect(format.receiptMoney(13.89, null)).toBe('13,89');
    expect(format.receiptMoney(null, 'EUR')).toBe('—');
  });
});
