package cz.kvalitacena.controller;


/** Stránka letáku pro moderátora — {@code url} je null, když soubory smazala retence. */
public record LeafletPageView(int pageNo, int width, int height, String url) {
}
