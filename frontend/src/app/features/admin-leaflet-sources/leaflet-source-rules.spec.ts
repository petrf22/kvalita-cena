import { describe, expect, it } from 'vitest';
import type { LeafletSource } from '../../models/catalog';
import {
  buildSourceInput,
  emptySourceForm,
  isHttpsUrl,
  parseAllowedHosts,
  sourceFormFrom,
  sourceFormProblems,
} from './leaflet-source-rules';

const valid = {
  ...emptySourceForm(),
  chain: { id: '7', name: 'Albert' },
  name: 'Týdenní leták',
  url: 'https://example.com/letak.pdf',
};

describe('formulář zdroje letáků', () => {
  it('nový zdroj je vypnutý a kontroluje se denně', () => {
    const form = emptySourceForm();
    expect(form.enabled).toBe(false);
    expect(form.checkIntervalHours).toBe(24);
    expect(form.fetchKind).toBe('DIRECT_PDF');
  });

  it('adresa musí být https s hostitelem a bez přihlašovacích údajů', () => {
    expect(isHttpsUrl('https://example.com/a.pdf')).toBe(true);
    expect(isHttpsUrl(' https://example.com ')).toBe(true);
    expect(isHttpsUrl('http://example.com/a.pdf')).toBe(false);
    expect(isHttpsUrl('https://user:pass@example.com/')).toBe(false);
    expect(isHttpsUrl('example.com')).toBe(false);
  });

  it('úplný zdroj nemá problém', () => {
    expect(sourceFormProblems(valid)).toEqual([]);
  });

  it('hlásí chybějící řetězec, název, adresu a interval mimo rozsah', () => {
    expect(sourceFormProblems({ ...emptySourceForm(), checkIntervalHours: 0 })).toEqual([
      'chain',
      'name',
      'url',
      'interval',
    ]);
    expect(sourceFormProblems({ ...valid, checkIntervalHours: 721 })).toEqual(['interval']);
    expect(sourceFormProblems({ ...valid, checkIntervalHours: 1.5 })).toEqual(['interval']);
  });

  it('stránka s odkazy potřebuje platný regulární výraz', () => {
    expect(sourceFormProblems({ ...valid, fetchKind: 'INDEX_PAGE' })).toEqual(['pattern']);
    expect(sourceFormProblems({ ...valid, fetchKind: 'INDEX_PAGE', linkPattern: '([' })).toEqual([
      'pattern',
    ]);
    expect(
      sourceFormProblems({ ...valid, fetchKind: 'INDEX_PAGE', linkPattern: '\\.pdf$' }),
    ).toEqual([]);
  });

  it('regex odkazů posílá jen u stránky s odkazy, prázdnou poznámku jako null', () => {
    const direct = buildSourceInput({ ...valid, linkPattern: '\\.pdf$', termsNote: ' ' });
    expect(direct.linkPattern).toBeNull();
    expect(direct.termsNote).toBeNull();
    expect(direct.chainId).toBe('7');
    const index = buildSourceInput({
      ...valid,
      fetchKind: 'INDEX_PAGE',
      linkPattern: ' \\.pdf$ ',
      name: ' Leták ',
    });
    expect(index.linkPattern).toBe('\\.pdf$');
    expect(index.name).toBe('Leták');
  });

  it('převezme uložený zdroj do formuláře', () => {
    const source = {
      id: '1',
      chain: { id: '7', name: 'Albert', chainType: 'CHAIN', country: 'CZ' },
      name: 'Leták',
      fetchKind: 'INDEX_PAGE',
      url: 'https://example.com',
      linkPattern: null,
      enabled: true,
      checkIntervalHours: 12,
      lastCheckedAt: null,
      lastError: null,
      termsNote: null,
      allowedHosts: ['cdn.example.net', 'img.example.org'],
    } as LeafletSource;
    expect(sourceFormFrom(source)).toEqual({
      chain: { id: '7', name: 'Albert', country: 'CZ' },
      name: 'Leták',
      fetchKind: 'INDEX_PAGE',
      url: 'https://example.com',
      linkPattern: '',
      enabled: true,
      checkIntervalHours: 12,
      termsNote: '',
      allowedHosts: 'cdn.example.net\nimg.example.org',
    });
  });

  it('povolené domény: holá jména, malými písmeny, bez duplicit, nejvýš deset', () => {
    expect(parseAllowedHosts(' CDN.Example.net.,\nimg.example.org  cdn.example.net ')).toEqual([
      'cdn.example.net',
      'img.example.org',
    ]);
    expect(sourceFormProblems({ ...valid, allowedHosts: 'cdn.example.net' })).toEqual([]);
    for (const bad of ['https://cdn.example.net', 'localhost', '10.0.0.1', 'cdn.example.net/x']) {
      expect(sourceFormProblems({ ...valid, allowedHosts: bad })).toEqual(['hosts']);
    }
    const eleven = Array.from({ length: 11 }, (_, i) => `h${i}.example.net`).join(',');
    expect(sourceFormProblems({ ...valid, allowedHosts: eleven })).toEqual(['hosts']);
    expect(buildSourceInput({ ...valid, allowedHosts: '' }).allowedHosts).toEqual([]);
  });
});
