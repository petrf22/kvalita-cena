package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.ChainCategory;
import cz.kvalitacena.db.entity.ChainFormat;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.StoreCountQualifier;

import java.util.List;

/** Celý řetězec ze správy (vynechané pole = prázdná hodnota). Země se nemění, proto tu není. */
public record RetailChainInput(String name, ChainCategory category, ChainFormat format, String owner,
    ChainStatus status, Integer storeCount, StoreCountQualifier storeCountQualifier, String storeCountAsOf,
    List<String> aliases, String note, Boolean verified, String sourceUrl) {
}
