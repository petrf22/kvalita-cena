package cz.kvalitacena.controller;

import java.util.List;

/**
 * {@code status} odliší výpadek Nominatimu od adresy, kterou nezná — prázdné {@code candidates}
 * samy o sobě obojí znamenají. {@code areas} jsou obce, na kterých má klient otevřít mapu, když
 * dům OSM nezná; není to poloha obchodu a neukládá se.
 */
public record GeocodeResult(OsmLookupStatus status, List<GeocodeCandidate> candidates, List<GeocodeCandidate> areas,
    String attribution) {
}
