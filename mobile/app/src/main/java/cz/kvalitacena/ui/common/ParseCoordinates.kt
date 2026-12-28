package cz.kvalitacena.ui.common

import kotlin.math.abs

private const val NUMBER = """(\d{1,3}[.,]\d+)\s*°?"""
private const val SEPARATOR = """(?:\s*[,;]\s*|\s+)"""
private const val SIDE = "([NSEW])"

/** „48.7293, 20.7390" — jen tady smí být znaménko; se světovou stranou by bylo dvojznačné. */
private val PLAIN = Regex("""(-?\d{1,3}[.,]\d+)\s*°?$SEPARATOR(-?\d{1,3}[.,]\d+)\s*°?""")

/** „N 48.7293 E 20.7390" */
private val SIDE_FIRST = Regex("""$SIDE\s*$NUMBER$SEPARATOR$SIDE\s*$NUMBER""", RegexOption.IGNORE_CASE)

/** „48.7293N 20.7390E" */
private val SIDE_LAST = Regex("""$NUMBER\s*$SIDE$SEPARATOR$NUMBER\s*$SIDE""", RegexOption.IGNORE_CASE)

// Hodnoty v odkazu musí být číselné CELÉ — z „mlat=48,7293" by jinak zbylo 48, bod o desítky km vedle.
private const val DECIMAL = """(-?\d+(?:\.\d+)?)"""
private val OSM_VIEW = Regex("""#map=\d+(?:\.\d+)?/$DECIMAL/$DECIMAL(?=&|$)""")
private val OSM_MARKER = Regex("""[?&]ml(?:at|on)=""")
private val OSM_MARKER_LAT = Regex("""[?&]mlat=$DECIMAL(?=[&#]|$)""")
private val OSM_MARKER_LON = Regex("""[?&]mlon=$DECIMAL(?=[&#]|$)""")

/**
 * Souřadnice (šířka, délka) zkopírované z jiné mapy: „48.7293, 20.7390", „48,7293; 20,7390",
 * „48.7293N, 20.7390E", „N 48.7293 E 20.7390" nebo odkaz z openstreetmap.org. Desetinná část je
 * povinná — „48,20" by jinak šlo číst jako dvojici i jako jedno číslo. Nečitelný vstup = `null`.
 * Webový protějšek se stejnými testy: frontend shared/parse-coordinates.ts.
 */
fun parseCoordinates(input: String): Pair<Double, Double>? {
  val text = input.trim()
  if (OSM_MARKER.containsMatchIn(text)) {
    // Nečitelná značka se nenahrazuje výřezem mapy, ten může být jinde.
    val lat = OSM_MARKER_LAT.find(text) ?: return null
    val lon = OSM_MARKER_LON.find(text) ?: return null
    return validPoint(toNumber(lat.groupValues[1]), toNumber(lon.groupValues[1]))
  }
  OSM_VIEW.find(text)?.destructured?.let { (lat, lon) -> return validPoint(toNumber(lat), toNumber(lon)) }

  PLAIN.matchEntire(text)?.destructured?.let { (lat, lon) -> return validPoint(toNumber(lat), toNumber(lon)) }
  SIDE_FIRST.matchEntire(text)?.destructured?.let { (side1, first, side2, second) ->
    return sidedPoint(first, side1, second, side2)
  }
  SIDE_LAST.matchEntire(text)?.destructured?.let { (first, side1, second, side2) ->
    return sidedPoint(first, side1, second, side2)
  }
  return null
}

private fun sidedPoint(first: String, firstSide: String, second: String, secondSide: String): Pair<Double, Double>? {
  fun isLat(side: String) = side.uppercase() in setOf("N", "S")
  if (isLat(firstSide) == isLat(secondSide)) return null
  val a = signed(first, firstSide)
  val b = signed(second, secondSide)
  return if (isLat(firstSide)) validPoint(a, b) else validPoint(b, a)
}

private fun signed(value: String, side: String): Double =
  if (side.uppercase() in setOf("S", "W")) -toNumber(value) else toNumber(value)

private fun toNumber(value: String): Double = value.replace(',', '.').toDouble()

private fun validPoint(lat: Double, lon: Double): Pair<Double, Double>? =
  if (abs(lat) <= 90 && abs(lon) <= 180) lat to lon else null
