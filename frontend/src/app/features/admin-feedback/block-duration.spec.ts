import { describe, expect, it } from 'vitest';
import { blockUntil } from './block-duration';

describe('blockUntil', () => {
  const now = new Date('2026-12-20T10:00:00Z');

  it('has no end for a permanent block', () => {
    expect(blockUntil('forever', now, null)).toBeNull();
  });

  it('adds 7 or 30 days to now', () => {
    expect(blockUntil('days7', now, null)).toBe('2026-12-27T10:00:00.000Z');
    expect(blockUntil('days30', now, null)).toBe('2027-01-19T10:00:00.000Z');
  });

  it('ends a custom block at the end of the chosen local day', () => {
    const chosen = new Date(2027, 0, 15, 8, 30);
    const until = new Date(blockUntil('custom', now, chosen)!);
    expect([until.getFullYear(), until.getMonth(), until.getDate()]).toEqual([2027, 0, 15]);
    expect([until.getHours(), until.getMinutes()]).toEqual([23, 59]);
  });

  it('treats a missing custom date as no end (the form does not allow it)', () => {
    expect(blockUntil('custom', now, null)).toBeNull();
  });
});
