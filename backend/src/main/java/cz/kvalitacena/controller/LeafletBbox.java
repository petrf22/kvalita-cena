package cz.kvalitacena.controller;


/** Výřez položky na stránce letáku, relativně 0–1 (docs/letaky.md). */
public record LeafletBbox(double x, double y, double w, double h) {
}
