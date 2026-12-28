package cz.kvalitacena.controller;

import java.util.List;

/**
 * {@code status} odliší výpadek Nominatimu od adresy, kterou nezná — prázdné {@code candidates}
 * samy o sobě obojí znamenají.
 */
public record GeocodeResult(OsmLookupStatus status, List<GeocodeCandidate> candidates, String attribution) {
}
