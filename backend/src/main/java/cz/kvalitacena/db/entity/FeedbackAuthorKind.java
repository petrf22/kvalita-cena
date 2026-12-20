package cz.kvalitacena.db.entity;

/** Kdo zprávu ve vlákně napsal — správce se ukládá jen jako role, ne jako konkrétní účet. */
public enum FeedbackAuthorKind {
  USER,
  ADMIN
}
