package cz.kvalitacena.controller;


/** Nastavení letáků pro web moderátora (app.leaflet.*). */
public record LeafletSettings(double bulkApproveMinConfidence, int maxFileMb) {
}
