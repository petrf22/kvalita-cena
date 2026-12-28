package cz.kvalitacena.controller;

/** {@code country} je kód země bodu (velkými písmeny), {@code null}, když ho Nominatim neuvedl. */
public record GeocodeCandidate(double lat, double lon, String displayName, String osmRef, String country) {
}
