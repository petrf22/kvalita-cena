package cz.kvalitacena.db.entity;

/** Stav akčního letáku (ai.leaflet.status, docs/letaky.md, „Stavy letáku"). */
public enum LeafletStatus {
  QUEUED,
  PROCESSING,
  RECOGNIZED,
  APPROVED,
  REJECTED,
  FAILED
}
