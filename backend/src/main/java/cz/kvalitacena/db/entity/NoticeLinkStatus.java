package cz.kvalitacena.db.entity;

/**
 * Vazba upozornění na zboží/řetězec — {@code SUGGESTED} navrhl agent, {@code CONFIRMED} potvrdil
 * moderátor. Při zveřejnění se nepotvrzené vazby mažou (docs/upozorneni.md, „Zásady").
 */
public enum NoticeLinkStatus {
  SUGGESTED,
  CONFIRMED
}
