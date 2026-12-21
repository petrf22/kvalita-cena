import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth-service';
import { CountryService } from '../../services/country-service';
import { FeedbackPromptService } from '../../services/feedback-prompt-service';
import { LanguageService } from '../../services/language-service';
import { NoticeFeedService } from '../../services/notice-feed-service';
import { NoticeService } from '../../services/notice-service';
import { ProductService } from '../../services/product-service';
import { SearchPage } from './search-page';

describe('SearchPage — odhlášení na stránce hledání', () => {
  const draft = { items: [{ product: { id: '1', status: 'DRAFT' } }], totalCount: 1 };
  const accountUid = signal<string | null>('a');
  let response: Observable<unknown>;
  let page: SearchPage;

  beforeEach(() => {
    accountUid.set('a');
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    TestBed.configureTestingModule({
      providers: [
        SearchPage,
        { provide: AuthService, useValue: { accountUid } },
        { provide: Router, useValue: {} },
        { provide: CountryService, useValue: { country: signal('CZ') } },
        { provide: LanguageService, useValue: { lang: signal('cs') } },
        { provide: NoticeFeedService, useValue: {} },
        { provide: NoticeService, useValue: {} },
        { provide: FeedbackPromptService, useValue: { refresh: () => {} } },
        {
          provide: ProductService,
          useValue: {
            searchFacets: () => NEVER,
            categories: () => NEVER,
            searchProducts: () => response,
          },
        },
      ],
    });
    page = TestBed.inject(SearchPage);
    TestBed.tick();
    page['query'].set('máslo');
  });

  it('zahodí výsledky včetně vlastního nepotvrzeného zboží', () => {
    response = of(draft);
    page.search();
    expect(page['items']()).toHaveLength(1);
    accountUid.set(null);
    TestBed.tick();
    expect(page['items']()).toEqual([]);
    expect(page['query']()).toBe('');
    expect(page['hasSearched']()).toBe(false);
  });

  it('zahodí i odpověď, která dorazí až po odhlášení', () => {
    const late = new Subject<unknown>();
    response = late;
    page.search();
    accountUid.set(null);
    TestBed.tick();
    late.next(draft);
    expect(page['items']()).toEqual([]);
    expect(page['loading']()).toBe(false);
  });
});
