package cz.kvalitacena.db.entity;

/**
 * {@code HIGH} = nejíst/nepoužívat, vrátit — smí ho mít jen {@link NoticeKind#RECALL}
 * (docs/upozorneni.md, „Druhy a sentiment").
 */
public enum NoticeSeverity {
  HIGH,
  INFO
}
