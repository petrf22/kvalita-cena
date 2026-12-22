import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CountryService } from '../services/country-service';
import { LanguageService } from '../services/language-service';
import { StoreService } from '../services/store-service';
import { ChainChoice, ChainSelect } from './chain-select';

/** Přístup k chráněným členům šablony — klikání v nz-select by testovalo knihovnu, ne výběr. */
interface Internals {
  country(): string;
  options(): ChainChoice[];
  failed(): boolean;
  onCountryChange(code: string): void;
  onSelect(id: string | null): void;
  onOpenChange(open: boolean): void;
  search(query: string): void;
  isOutsideSearch(option: ChainChoice): boolean;
}

describe('ChainSelect', () => {
  let calls: Array<[string | null, string | null]>;
  let respond: (country: string | null) => Observable<ChainChoice[]>;

  beforeEach(() => {
    calls = [];
    respond = (country) => of(country === 'CZ' ? [{ id: '4', name: 'Billa' }] : []);
    TestBed.configureTestingModule({
      imports: [
        ChainSelect,
        TranslocoTestingModule.forRoot({
          langs: { cs: {} },
          translocoConfig: { availableLangs: ['cs'], defaultLang: 'cs' },
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: StoreService,
          useValue: {
            chains: (query: string | null, country: string | null) => {
              calls.push([query, country]);
              return respond(country);
            },
          },
        },
        {
          provide: CountryService,
          useValue: { country: () => 'SK', countryCodes: () => ['CZ', 'SK'] },
        },
        { provide: LanguageService, useValue: { lang: () => 'cs' } },
      ],
    });
  });

  function create(chain: ChainChoice | null = null) {
    const fixture = TestBed.createComponent(ChainSelect);
    fixture.componentRef.setInput('label', 'Řetězec');
    fixture.componentRef.setInput('chain', chain);
    const emitted: Array<ChainChoice | null> = [];
    fixture.componentInstance.chainChange.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
    return { select: fixture.componentInstance as unknown as Internals, emitted };
  }

  it('always asks for an explicit country and finds the chain after switching it', () => {
    const { select, emitted } = create();
    expect(calls).toEqual([]);
    select.onOpenChange(true);
    expect(calls).toEqual([[null, 'SK']]);
    expect(select.options()).toEqual([]);

    select.onCountryChange('CZ');
    select.onOpenChange(true);
    expect(calls.at(-1)).toEqual([null, 'CZ']);
    select.onSelect('4');
    expect(emitted).toEqual([{ id: '4', name: 'Billa', country: 'CZ' }]);
  });

  it('starts in the country of the selected chain and clears it when the country changes', () => {
    const { select, emitted } = create({ id: '4', name: 'Billa', country: 'CZ' });
    expect(select.country()).toBe('CZ');
    select.onCountryChange('SK');
    expect(emitted).toEqual([null]);
  });

  it('distinguishes a failed request from an empty result', () => {
    const { select } = create({ id: '4', name: 'Billa', country: 'CZ' });
    select.onOpenChange(true);
    expect(select.failed()).toBe(false);
    respond = () => throwError(() => new Error('offline'));
    select.search('lidl');
    expect(select.failed()).toBe(true);
    // Zůstane jen vybraný řetězec, ne výsledky předchozího hledání.
    expect(select.options()).toEqual([{ id: '4', name: 'Billa', country: 'CZ' }]);
  });

  it('hides the selected chain in the menu when the search does not match it', () => {
    const billa = { id: '4', name: 'Billa', country: 'CZ' };
    const { select } = create(billa);
    select.onOpenChange(true);
    expect(select.isOutsideSearch(billa)).toBe(false);
    respond = () => of([]);
    select.search('xyz');
    expect(select.isOutsideSearch(billa)).toBe(true);
    select.onOpenChange(true);
    expect(select.isOutsideSearch(billa)).toBe(false);
  });
});
