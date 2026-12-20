package cz.kvalitacena.db.entity;

/** Jak agent ze zdroje získá leták (ai.leaflet_source.fetch_kind, docs/letaky.md, „Zdroje letáků"). */
public enum LeafletFetchKind {
  DIRECT_PDF,
  INDEX_PAGE
}
