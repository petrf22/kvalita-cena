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

describe('SearchPage — změna země za běhu', () => {
  it('načte filtry nové země, zruší obchod staré a zahodí její opožděné výsledky', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const country = signal('CZ');
    const facetCountries: string[] = [];
    const searches: Array<{ country: string; storeId: string | null; offset: number }> = [];
    const responses: Subject<unknown>[] = [];
    TestBed.configureTestingModule({
      providers: [
        SearchPage,
        { provide: AuthService, useValue: { accountUid: signal('a') } },
        { provide: Router, useValue: {} },
        { provide: CountryService, useValue: { country } },
        { provide: LanguageService, useValue: { lang: signal('cs') } },
        { provide: NoticeFeedService, useValue: {} },
        { provide: NoticeService, useValue: {} },
        { provide: FeedbackPromptService, useValue: { refresh: () => {} } },
        {
          provide: ProductService,
          useValue: {
            searchFacets: (code: string) => {
              facetCountries.push(code);
              return of({ stores: [{ id: code }], cities: [] });
            },
            categories: () => NEVER,
            searchProducts: (args: { country: string; storeId: string | null; offset: number }) => {
              searches.push(args);
              const response = new Subject<unknown>();
              responses.push(response);
              return response;
            },
          },
        },
      ],
    });
    const page = TestBed.inject(SearchPage);
    TestBed.tick();
    page['query'].set('máslo');
    page['storeId'].set('cz-obchod');
    page['pageIndex'].set(3);
    page['runSearch']();

    country.set('SK');
    TestBed.tick();

    expect(facetCountries).toEqual(['CZ', 'SK']);
    expect(searches.at(-1)).toMatchObject({ country: 'SK', storeId: null, offset: 0 });
    responses[0].next({ items: [{ product: { id: 'cz' } }], totalCount: 1 });
    expect(page['items']()).toEqual([]);
    responses[1].next({ items: [{ product: { id: 'sk' } }], totalCount: 1 });
    expect(page['items']()).toHaveLength(1);

    // Rozběhnuté hledání, smazaný text a pak změna země — opožděná odpověď se nesmí ukázat.
    page['runSearch']();
    page['query'].set('');
    country.set('PL');
    TestBed.tick();
    responses[2].next({ items: [{ product: { id: 'sk' } }], totalCount: 1 });
    expect(page['items']()).toEqual([]);
    expect(page['hasSearched']()).toBe(false);
    expect(searches).toHaveLength(3);
  });
});
