import { describe, expect, it } from 'vitest';
import { classifyCodeQuery } from './code-query';

describe('classifyCodeQuery', () => {
  it('globální EAN-13 s mezerami okolo je ean', () => {
    expect(classifyCodeQuery(' 8594001234585 ')).toEqual({ kind: 'ean', code: '8594001234585' });
  });

  it('etiketa z váhy (prefix 2) je scale', () => {
    expect(classifyCodeQuery('2000000000008')).toEqual({ kind: 'scale' });
  });

  it('číslo se špatnou kontrolní číslicí je text', () => {
    expect(classifyCodeQuery('8594001234586')).toEqual({ kind: 'text' });
  });

  it('název je text', () => {
    expect(classifyCodeQuery('mléko')).toEqual({ kind: 'text' });
  });
});
