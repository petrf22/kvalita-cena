/** Doba blokace zpětné vazby v administraci. */
export type BlockDuration = 'forever' | 'days7' | 'days30' | 'custom';

export const BLOCK_DURATIONS: readonly BlockDuration[] = ['forever', 'days7', 'days30', 'custom'];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Konec blokace pro `blockFeedbackUser.until` (ISO) — `null` = bez konce. Vlastní datum platí
 * do konce zvoleného dne v čase správce, ať „do 31. 12." neskončí už o půlnoci na začátku dne.
 */
export function blockUntil(
  duration: BlockDuration,
  now: Date,
  customDate: Date | null,
): string | null {
  switch (duration) {
    case 'forever':
      return null;
    case 'days7':
      return new Date(now.getTime() + 7 * DAY_MS).toISOString();
    case 'days30':
      return new Date(now.getTime() + 30 * DAY_MS).toISOString();
    case 'custom': {
      if (!customDate) return null;
      const end = new Date(customDate);
      end.setHours(23, 59, 59, 999);
      return end.toISOString();
    }
  }
}
