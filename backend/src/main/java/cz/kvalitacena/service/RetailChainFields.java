package cz.kvalitacena.service;

import cz.kvalitacena.db.entity.ChainFormat;
import cz.kvalitacena.db.entity.ChainType;
import cz.kvalitacena.db.entity.RetailChain;

import java.net.URI;
import java.util.List;
import java.util.Objects;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Pole řetězce, která plní import a zároveň je smí upravit správce. Jeden seznam pro obě strany:
 * správa porovná a zamkne ({@link RetailChain#getLockedFields}), import zamčená přeskočí.
 */
final class RetailChainFields {

  private static final int MAX_NAME = 120;
  private static final int MAX_NOTE = 2000;
  private static final int MAX_URL = 500;
  private static final int MAX_ALIASES = 30;
  private static final Pattern AS_OF = Pattern.compile("\\d{4}(-(0[1-9]|1[0-2]))?");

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

  /** Ořízne texty, zahodí opakované názvy a upřesnění bez počtu — aby uložení formuláře beze změny nic nezměnilo. */
  static void normalize(RetailChain chain) {
    chain.setName(trim(chain.getName()));
    chain.setOwner(trim(chain.getOwner()));
    chain.setNote(trim(chain.getNote()));
    chain.setSourceUrl(trim(chain.getSourceUrl()));
    chain.setStoreCountAsOf(chain.getStoreCount() == null ? null : trim(chain.getStoreCountAsOf()));
    if (chain.getStoreCount() == null) chain.setStoreCountQualifier(null);
    chain.setAliases(chain.getAliases().stream().map(RetailChainFields::trim).distinct().toList());
  }

  /** Stejná pravidla pro import i správu: co projde importem, musí jít uložit i ve formuláři. */
  static boolean isValid(RetailChain chain) {
    return chain.getName() != null && fits(chain.getName(), MAX_NAME) && chain.getStatus() != null
        && fits(chain.getOwner(), MAX_NAME)
        && (chain.getStoreCount() == null || chain.getStoreCount() >= 0)
        && (chain.getStoreCountAsOf() == null || AS_OF.matcher(chain.getStoreCountAsOf()).matches())
        && chain.getAliases().size() <= MAX_ALIASES
        && chain.getAliases().stream().allMatch(alias -> alias != null && fits(alias, MAX_NAME))
        && fits(chain.getNote(), MAX_NOTE)
        && fits(chain.getSourceUrl(), MAX_URL) && isWebUrl(chain.getSourceUrl());
  }

  /** Odkaz se vypisuje do {@code href}, proto jen http(s). */
  private static boolean isWebUrl(String url) {
    if (url == null) return true;
    try {
      URI uri = URI.create(url);
      return ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
          && uri.getHost() != null;
    } catch (IllegalArgumentException e) {
      return false;
    }
  }

  private static boolean fits(String value, int max) {
    return value == null || value.length() <= max;
  }

  private static String trim(String value) {
    return value == null || value.isBlank() ? null : value.trim();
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
