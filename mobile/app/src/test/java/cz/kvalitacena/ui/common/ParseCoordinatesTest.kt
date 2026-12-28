package cz.kvalitacena.ui.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Stejné případy má webový parse-coordinates.spec.ts. */
class ParseCoordinatesTest {

  @Test
  fun `přečte běžné zápisy i odkaz z OpenStreetMap`() {
    listOf(
      "48.7293, 20.7390",
      "48.7293,20.7390",
      "  48.7293 20.7390  ",
      "48,7293; 20,7390",
      "48,7293, 20,7390",
      "48.7293N, 20.7390E",
      "48.7293° N, 20.7390° E",
      "N 48.7293, E 20.7390",
      "20.7390E, 48.7293N",
      "N 48.7293 E 20.7390",
      "E 20.7390 N 48.7293",
      "48.7293N 20.7390E",
      "https://www.openstreetmap.org/#map=19/48.7293/20.7390&layers=N",
      "https://www.openstreetmap.org/#map=19/48.7293/20.7390",
      "https://www.openstreetmap.org/?mlat=48.7293&mlon=20.7390#map=12/50.1/14.4",
    ).forEach { assertEquals(it, 48.7293 to 20.739, parseCoordinates(it)) }
  }

  @Test
  fun `jih a západ jsou záporné`() {
    assertEquals(-33.85 to -70.65, parseCoordinates("33.8500S, 70.6500W"))
    assertEquals(-33.85 to -70.65, parseCoordinates("-33.8500, -70.6500"))
  }

  @Test
  fun `nečitelný vstup odmítne`() {
    listOf(
      "",
      "Smolník 210",
      "48.7293",
      "48,7293",
      "48,20",
      "98.7293, 20.7390",
      "48.7293, 200.7390",
      "48.7293N, 20.7390N",
      "-33.8500S, -70.6500W",
      "33.8500S, -70.6500W",
      "-33.8500N, 70.6500",
      "https://www.openstreetmap.org/?mlat=48,7293&mlon=20,7390",
      "https://www.openstreetmap.org/?mlat=48,7293&mlon=20,7390#map=12/50.1/14.4",
      "https://www.openstreetmap.org/?mlat=48.7293",
      "https://www.openstreetmap.org/#map=19/48,7293/20,7390",
      "https://www.openstreetmap.org/#map=19/48.7293/20.7390.5",
    ).forEach { assertNull(it, parseCoordinates(it)) }
  }
}
