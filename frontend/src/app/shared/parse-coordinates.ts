export interface MapPoint {
  lat: number;
  lon: number;
}

const NUMBER = String.raw`(\d{1,3}[.,]\d+)\s*°?`;
const SEPARATOR = String.raw`(?:\s*[,;]\s*|\s+)`;
const SIDE = '([NSEW])';
/** „48.7293, 20.7390" — jen tady smí být znaménko; se světovou stranou by bylo dvojznačné. */
const PLAIN = new RegExp(String.raw`^(-?\d{1,3}[.,]\d+)\s*°?${SEPARATOR}(-?\d{1,3}[.,]\d+)\s*°?$`);
/** „N 48.7293 E 20.7390" */
const SIDE_FIRST = new RegExp(
  String.raw`^${SIDE}\s*${NUMBER}${SEPARATOR}${SIDE}\s*${NUMBER}$`,
  'i',
);
/** „48.7293N 20.7390E" */
const SIDE_LAST = new RegExp(String.raw`^${NUMBER}\s*${SIDE}${SEPARATOR}${NUMBER}\s*${SIDE}$`, 'i');

// Hodnoty v odkazu musí být číselné CELÉ — z „mlat=48,7293" by jinak zbylo 48, bod o desítky km vedle.
const DECIMAL = String.raw`(-?\d+(?:\.\d+)?)`;
const OSM_VIEW = new RegExp(String.raw`#map=\d+(?:\.\d+)?/${DECIMAL}/${DECIMAL}(?=&|$)`);
const OSM_MARKER = /[?&]ml(?:at|on)=/;
const OSM_MARKER_LAT = new RegExp(String.raw`[?&]mlat=${DECIMAL}(?=[&#]|$)`);
const OSM_MARKER_LON = new RegExp(String.raw`[?&]mlon=${DECIMAL}(?=[&#]|$)`);

/**
 * Souřadnice zkopírované z jiné mapy: „48.7293, 20.7390", „48,7293; 20,7390", „48.7293N,
 * 20.7390E", „N 48.7293 E 20.7390" nebo odkaz z openstreetmap.org. Desetinná část je povinná —
 * „48,20" by jinak šlo číst jako dvojici i jako jedno číslo. Nečitelný vstup = `null`. Mobilní
 * protějšek se stejnými testy: ui/common/ParseCoordinates.kt.
 */
export function parseCoordinates(input: string): MapPoint | null {
  const text = input.trim();
  if (OSM_MARKER.test(text)) {
    // Nečitelná značka se nenahrazuje výřezem mapy, ten může být jinde.
    const lat = OSM_MARKER_LAT.exec(text);
    const lon = OSM_MARKER_LON.exec(text);
    return lat && lon ? validPoint(Number(lat[1]), Number(lon[1])) : null;
  }
  const view = OSM_VIEW.exec(text);
  if (view) return validPoint(Number(view[1]), Number(view[2]));

  const plain = PLAIN.exec(text);
  if (plain) return validPoint(toNumber(plain[1]), toNumber(plain[2]));
  const sideFirst = SIDE_FIRST.exec(text);
  if (sideFirst) return sidedPoint(sideFirst[2], sideFirst[1], sideFirst[4], sideFirst[3]);
  const sideLast = SIDE_LAST.exec(text);
  if (sideLast) return sidedPoint(sideLast[1], sideLast[2], sideLast[3], sideLast[4]);
  return null;
}

function sidedPoint(
  first: string,
  firstSide: string,
  second: string,
  secondSide: string,
): MapPoint | null {
  const isLat = (side: string) => 'NS'.includes(side.toUpperCase());
  if (isLat(firstSide) === isLat(secondSide)) return null;
  const a = signed(first, firstSide);
  const b = signed(second, secondSide);
  return isLat(firstSide) ? validPoint(a, b) : validPoint(b, a);
}

function signed(value: string, side: string): number {
  return 'SW'.includes(side.toUpperCase()) ? -toNumber(value) : toNumber(value);
}

function toNumber(value: string): number {
  return Number(value.replace(',', '.'));
}

function validPoint(lat: number, lon: number): MapPoint | null {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
