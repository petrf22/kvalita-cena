package cz.kvalitacena.db.entity;

/** Rozsah strojového tokenu (auth.api_token, docs/ai.md, „Účtenky"). */
public enum ApiTokenScope {
  /** Worker účtenek — lease, obrázky, výsledek (/api/worker/receipts/**). */
  RECEIPT_WORKER,
  /**
   * Kurátor označení z účtenek (tools/uctenky/curate.py, /api/curator/**) — vidí jen
   * agregovaná nespárovaná označení a smí zapsat mapování označení → zboží. Oddělený od
   * workeru, ať token na stroji s OCR nemůže měnit katalog.
   */
  LABEL_CURATOR,
  /**
   * Agent upozornění ke zboží (tools/upozorneni/, /api/agent/notices/**, docs/upozorneni.md) —
   * zakládá návrhy do fronty moderátora a čte veřejný katalog. Zveřejnit (a založit zboží
   * s potvrzenou vazbou) smí jen nález z úředního zdroje, jehož URL leží na doméně toho úřadu
   * ({@code app.notice.official-sources}, NoticeProperties.isOfficial) — samotné id zdroje,
   * které agent pošle, nestačí. Únik tokenu tak umožní nanejvýš zveřejnit odkaz na skutečnou
   * stránku úřadu s vlastním shrnutím; proto se token drží mimo repo a dá se odvolat.
   */
  NOTICE_AGENT,
  /**
   * Agent akčních letáků (tools/letaky/, /api/agent/leaflets/**, docs/letaky.md) — stahuje
   * letáky ze zdrojů, které nastavil admin, a vrací NÁVRH položek. Nic nezveřejňuje a nezakládá
   * zboží; únik tokenu tak nanejvýš zaplní frontu moderátora.
   */
  LEAFLET_AGENT;

  /** Role Spring Security, kterou token dostane. */
  public String role() {
    return "ROLE_" + name();
  }
}
