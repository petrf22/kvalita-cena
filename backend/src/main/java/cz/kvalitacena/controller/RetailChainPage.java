package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.RetailChain;

import java.util.List;

/** Stránka správy řetězců. */
public record RetailChainPage(List<RetailChain> items, int total) {
}
