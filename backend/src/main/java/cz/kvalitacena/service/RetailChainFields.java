package cz.kvalitacena.service;

import cz.kvalitacena.db.entity.ChainFormat;
import cz.kvalitacena.db.entity.ChainType;
import cz.kvalitacena.db.entity.RetailChain;

import java.util.List;
import java.util.Objects;
import java.util.function.BiConsumer;
import java.util.function.Function;

/**
 * Pole řetězce, která plní import a zároveň je smí upravit správce. Jeden seznam pro obě strany:
 * správa porovná a zamkne ({@link RetailChain#getLockedFields}), import zamčená přeskočí.
 */
final class RetailChainFields {

  record Field<T>(String name, Function<RetailChain, T> getter, BiConsumer<RetailChain, T> setter) {

    /** Převezme hodnotu ze vzoru; {@code true}, když se lišila. */
    boolean copy(RetailChain from, RetailChain to) {
      T value = getter.apply(from);
      if (Objects.equals(value, getter.apply(to))) return false;
      setter.accept(to, value);
      return true;
    }
  }

  static final List<Field<?>> ALL = List.of(
      new Field<>("name", RetailChain::getName, RetailChain::setName),
      new Field<>("category", RetailChain::getCategory, RetailChain::setCategory),
      new Field<>("format", RetailChain::getFormat, RetailChainFields::setFormat),
      new Field<>("owner", RetailChain::getOwner, RetailChain::setOwner),
      new Field<>("status", RetailChain::getStatus, RetailChain::setStatus),
      new Field<>("storeCount", RetailChain::getStoreCount, RetailChain::setStoreCount),
      new Field<>("storeCountQualifier", RetailChain::getStoreCountQualifier, RetailChain::setStoreCountQualifier),
      new Field<>("storeCountAsOf", RetailChain::getStoreCountAsOf, RetailChain::setStoreCountAsOf),
      new Field<>("aliases", RetailChain::getAliases, RetailChain::setAliases),
      new Field<>("note", RetailChain::getNote, RetailChain::setNote),
      new Field<>("verified", RetailChain::isVerified, RetailChain::setVerified),
      new Field<>("sourceUrl", RetailChain::getSourceUrl, RetailChain::setSourceUrl));

  private RetailChainFields() {
  }

  /** Typ obchodu se řídí formátem jen mezi CHAIN a ONLINE — ručně zadaný farmářský obchod zůstává. */
  static void setFormat(RetailChain chain, ChainFormat format) {
    chain.setFormat(format);
    if (format == ChainFormat.ONLINE) {
      chain.setChainType(ChainType.ONLINE);
    } else if (chain.getChainType() == null || chain.getChainType() == ChainType.ONLINE) {
      chain.setChainType(ChainType.CHAIN);
    }
  }
}
