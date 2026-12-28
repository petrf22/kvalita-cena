package cz.kvalitacena.ui.common

import kotlin.math.abs

private const val NUMBER = """(-?\d{1,3}[.,]\d+)\s*°?"""

/** Dvojice čísel, u každého smí před ním nebo za ním stát světová strana. */
private val PAIR = Regex(
  """^([NSEW])?\s*$NUMBER\s*([NSEW])?(?:\s*[,;]\s*|\s+)([NSEW])?\s*$NUMBER\s*([NSEW])?$""",
  RegexOption.IGNORE_CASE,
)
private val OSM_VIEW = Regex("""#map=[\d.]+/(-?\d+(?:\.\d+)?)/(-?\d+(?:\.\d+)?)""")
private val OSM_MARKER_LAT = Regex("""[?&]mlat=(-?\d+(?:\.\d+)?)""")
private val OSM_MARKER_LON = Regex("""[?&]mlon=(-?\d+(?:\.\d+)?)""")

/**
 * Souřadnice (šířka, délka) zkopírované z jiné mapy: „48.7293, 20.7390", „48,7293; 20,7390",
 * „48.7293N, 20.7390E" nebo odkaz z openstreetmap.org. Desetinná část je povinná — „48,20" by
 * jinak šlo číst jako dvojici i jako jedno číslo. Nečitelný vstup = `null`. Webový protějšek se
 * stejnými testy: frontend shared/parse-coordinates.ts.
 */
fun parseCoordinates(input: String): Pair<Double, Double>? {
  val text = input.trim()
  val markerLat = OSM_MARKER_LAT.find(text)
  val markerLon = OSM_MARKER_LON.find(text)
  if (markerLat != null && markerLon != null) {
    return validPoint(markerLat.groupValues[1].toDouble(), markerLon.groupValues[1].toDouble())
  }
  OSM_VIEW.find(text)?.let { return validPoint(it.groupValues[1].toDouble(), it.groupValues[2].toDouble()) }

  val groups = PAIR.find(text)?.groupValues ?: return null
  if (groups[1].isNotEmpty() && groups[3].isNotEmpty()) return null
  if (groups[4].isNotEmpty() && groups[6].isNotEmpty()) return null
  val firstSide = (groups[1] + groups[3]).uppercase()
  val secondSide = (groups[4] + groups[6]).uppercase()
  // Znaménko i světová strana naráz („-33.85S") je dvojznačné — raději chyba než bod jinde.
  if (groups[2].startsWith("-") && firstSide.isNotEmpty()) return null
  if (groups[5].startsWith("-") && secondSide.isNotEmpty()) return null
  val first = signed(groups[2], firstSide)
  val second = signed(groups[5], secondSide)
  fun isLon(side: String) = side == "E" || side == "W"
  fun isLat(side: String) = side == "N" || side == "S"
  if ((isLon(firstSide) && isLon(secondSide)) || (isLat(firstSide) && isLat(secondSide))) return null
  return if (isLon(firstSide) || isLat(secondSide)) validPoint(second, first) else validPoint(first, second)
}

private fun signed(value: String, side: String): Double {
  val number = value.replace(',', '.').toDouble()
  return if (side == "S" || side == "W") -number else number
}

private fun validPoint(lat: Double, lon: Double): Pair<Double, Double>? =
  if (abs(lat) <= 90 && abs(lon) <= 180) lat to lon else null
