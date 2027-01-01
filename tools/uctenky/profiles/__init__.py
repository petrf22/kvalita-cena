"""Registr profilů řetězců.

Každý řetězec tiskne účtenku jinak, ale rozdíl je jen v hlavičce, patičce a vymezení
bloku položek — samotné skládání řádků je společné (lines.py). Profil proto dodává
jen detekci a tři metody, ne vlastní parser.
"""

from __future__ import annotations

from profiles import albert, billa, coop, generic, german, kaufland, pocet_cena, slovak, tamda, tesco, winshop
from profiles.base import Profile, ReceiptHeader

# WinShop a pocet-cena jsou pokladny poznané podle tvaru účtenky, ne řetězce — až za profily
# řetězců, které by je mohly používat.
_PROFILES: tuple[Profile, ...] = (albert.PROFILE, billa.PROFILE, kaufland.PROFILE, tamda.PROFILE, coop.PROFILE, tesco.PROFILE,
                                 winshop.PROFILE, pocet_cena.PROFILE)


# Obecný profil země. Země bez vlastního profilu čte český obecný (s varováním v parse.py).
_GENERIC: dict[str, Profile] = {
    "CZ": generic.PROFILE, "SK": slovak.PROFILE, "DE": german.PROFILE,
    # Rakousko čte německý profil; dokud ho neověří skutečná účtenka, parse.py přidá varování.
    "AT": german.PROFILE,
}


def detect(raw_lines: list[str], country: str = "CZ") -> Profile:
    """Vrátí první profil dané země, který se hlásí k hlavičce účtenky, jinak obecný profil."""
    for profile in _PROFILES:
        if profile.country == country and profile.matches(raw_lines):
            return profile
    return _GENERIC.get(country, generic.PROFILE)


def has_country(country: str) -> bool:
    return country in _GENERIC


def by_name(name: str) -> Profile | None:
    for profile in (*_PROFILES, *_GENERIC.values()):
        if profile.name == name:
            return profile
    return None


def names() -> list[str]:
    return [profile.name for profile in _PROFILES]


__all__ = ["Profile", "ReceiptHeader", "detect", "by_name", "names"]
