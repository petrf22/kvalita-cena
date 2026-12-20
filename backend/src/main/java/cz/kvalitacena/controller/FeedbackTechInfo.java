package cz.kvalitacena.controller;

/**
 * Technické údaje přiložené k vláknu jen se souhlasem uživatele — nic dalšího se nesbírá
 * (docs/soukromi.md, „Zpětná vazba"). Stejný tvar slouží jako vstup i výstup.
 */
public record FeedbackTechInfo(String appVersion, String platform, String os, String locale) {
}
