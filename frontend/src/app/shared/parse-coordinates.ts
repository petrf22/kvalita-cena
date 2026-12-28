export interface MapPoint {
  lat: number;
  lon: number;
}

const NUMBER = String.raw`(-?\d{1,3}[.,]\d+)\s*°?`;
/** Dvojice čísel, u každého smí před ním nebo za ním stát světová strana. */
const PAIR = new RegExp(
  String.raw`^([NSEW])?\s*${NUMBER}\s*([NSEW])?(?:\s*[,;]\s*|\s+)([NSEW])?\s*${NUMBER}\s*([NSEW])?$`,
  'i',
);
const OSM_VIEW = /#map=[\d.]+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/;
const OSM_MARKER_LAT = /[?&]mlat=(-?\d+(?:\.\d+)?)/;
const OSM_MARKER_LON = /[?&]mlon=(-?\d+(?:\.\d+)?)/;

/**
 * Souřadnice zkopírované z jiné mapy: „48.7293, 20.7390", „48,7293; 20,7390", „48.7293N,
 * 20.7390E" nebo odkaz z openstreetmap.org. Desetinná část je povinná — „48,20" by jinak šlo
 * číst jako dvojici i jako jedno číslo. Nečitelný vstup = `null`. Mobilní protějšek se stejnými
 * testy: ui/common/ParseCoordinates.kt.
 */
export function parseCoordinates(input: string): MapPoint | null {
  const text = input.trim();
  const markerLat = OSM_MARKER_LAT.exec(text);
  const markerLon = OSM_MARKER_LON.exec(text);
  if (markerLat && markerLon) return validPoint(Number(markerLat[1]), Number(markerLon[1]));
  const view = OSM_VIEW.exec(text);
  if (view) return validPoint(Number(view[1]), Number(view[2]));

  const pair = PAIR.exec(text);
  if (!pair) return null;
  if ((pair[1] && pair[3]) || (pair[4] && pair[6])) return null;
  // Znaménko i světová strana naráz („-33.85S") je dvojznačné — raději chyba než bod jinde.
  if (pair[2].startsWith('-') && (pair[1] || pair[3])) return null;
  if (pair[5].startsWith('-') && (pair[4] || pair[6])) return null;
  const firstSide = (pair[1] ?? pair[3] ?? '').toUpperCase();
  const secondSide = (pair[4] ?? pair[6] ?? '').toUpperCase();
  const first = signed(pair[2], firstSide);
  const second = signed(pair[5], secondSide);
  const isLon = (side: string) => side === 'E' || side === 'W';
  const isLat = (side: string) => side === 'N' || side === 'S';
  if ((isLon(firstSide) && isLon(secondSide)) || (isLat(firstSide) && isLat(secondSide))) {
    return null;
  }
  return isLon(firstSide) || isLat(secondSide)
    ? validPoint(second, first)
    : validPoint(first, second);
}

function signed(value: string, side: string): number {
  const number = Number(value.replace(',', '.'));
  return side === 'S' || side === 'W' ? -number : number;
}

function validPoint(lat: number, lon: number): MapPoint | null {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
