package cz.kvalitacena.service;

import java.time.ZoneId;
import java.util.Map;

/**
 * Časové pásmo státu z účtenky. Účtenka tiskne místní čas a databáze drží jen okamžik, takže
 * den nákupu (a s ním den kurzu) jde určit jen v pásmu obchodu. Zrcadlí {@code _COUNTRY_TIMEZONE}
 * v {@code tools/uctenky/locale_detect.py}, kterým worker vytištěný čas na okamžik převedl.
 */
public final class ReceiptTimezone {

  /** Neznámý stát a všechny země se stejným časem jako Praha. */
  private static final ZoneId DEFAULT = ZoneId.of("Europe/Prague");

  private static final Map<String, ZoneId> BY_COUNTRY = Map.ofEntries(
      Map.entry("BG", ZoneId.of("Europe/Sofia")),
      Map.entry("CY", ZoneId.of("Asia/Nicosia")),
      Map.entry("EE", ZoneId.of("Europe/Tallinn")),
      Map.entry("FI", ZoneId.of("Europe/Helsinki")),
      Map.entry("GB", ZoneId.of("Europe/London")),
      Map.entry("GR", ZoneId.of("Europe/Athens")),
      Map.entry("IE", ZoneId.of("Europe/Dublin")),
      Map.entry("LT", ZoneId.of("Europe/Vilnius")),
      Map.entry("LV", ZoneId.of("Europe/Riga")),
      Map.entry("PT", ZoneId.of("Europe/Lisbon")),
      Map.entry("RO", ZoneId.of("Europe/Bucharest")));

  private ReceiptTimezone() {
  }

  public static ZoneId forCountry(String country) {
    return country == null ? DEFAULT : BY_COUNTRY.getOrDefault(country, DEFAULT);
  }
}
