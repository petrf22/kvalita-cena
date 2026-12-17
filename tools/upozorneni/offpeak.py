"""Okna mimo špičku poskytovatele modelu — kdy smí naplánovaný běh agenta začít (README.md,
„Běh mimo špičku").

Nastavení (výchozí v profilu modelu, např. profiles/deepseek.env; přebije ho
/etc/kvalitacena/notice-agent.env, takže změna oken nepotřebuje nový obraz):

    KC_OFFPEAK_WINDOWS="Mon-Fri 04:00-06:00; Mon-Fri 10:00-01:00; Mon 00:00-01:00; Sat-Sun 00:00-24:00"
    KC_OFFPEAK_START_DELAY_MIN=15    # běh nejdřív tolik minut po začátku okna
    KC_OFFPEAK_END_MARGIN_MIN=60     # a nejpozději tolik minut před jeho koncem
    KC_OFFPEAK_TICK_MIN=15           # po kolika minutách tiká timer (musí sedět s OnCalendar)

Časy jsou vždy v UTC. Okno je „dny HH:MM-HH:MM", dny `Mon`…`Sun`, rozsah `Mon-Fri`, výčet
`Mon,Wed` nebo `*` (každý den). Konec ≤ začátek znamená přes půlnoc do dalšího dne, `24:00`
konec dne. Okna, která na sebe navazují (i přes půlnoc a přes víkend), se slijí do jednoho
souvislého — „konec off-peak" je skutečný konec, ne půlnoc v zápisu. Konec okna je výlučný
i při nulové rezervě (tik v 06:00:20 do okna končícího v 06:00 nepatří). Okno, do kterého
nepadne žádný tik timeru, se počítá jako nedosažitelné. Bez KC_OFFPEAK_WINDOWS (profily bez
slevy mimo špičku) smí běh začít kdykoli.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DAY_MIN = 24 * 60
WEEK_MIN = 7 * DAY_MIN
_WINDOW = re.compile(r"^(?P<days>\S+)\s+(?P<start>\d{1,2}:\d{2})\s*-\s*(?P<end>\d{1,2}:\d{2})$")


class OffPeakConfigError(ValueError):
    pass


def _minutes(value: str, allow_24: bool) -> int:
    hours, minutes = (int(part) for part in value.split(":"))
    total = hours * 60 + minutes
    if minutes > 59 or total > DAY_MIN or (total == DAY_MIN and not allow_24):
        raise OffPeakConfigError(f"neplatný čas {value!r}")
    return total


def _day(name: str) -> int:
    for index, day in enumerate(DAYS):
        if day.lower() == name.strip().lower():
            return index
    raise OffPeakConfigError(f"neznámý den {name!r} (čekám {', '.join(DAYS)})")


def _days(spec: str) -> list[int]:
    if spec == "*":
        return list(range(7))
    days: list[int] = []
    for part in spec.split(","):
        if "-" in part:
            first, last = (_day(d) for d in part.split("-", 1))
            days.extend((first + i) % 7 for i in range((last - first) % 7 + 1))
        else:
            days.append(_day(part))
    return sorted(set(days))


def parse_windows(text: str) -> list[tuple[int, int]]:
    """Okna jako souvislé úseky v minutách od pondělí 00:00 UTC, sloučené. Úsek přes konec
    týdne má konec > WEEK_MIN. Celý týden = [(0, WEEK_MIN)]."""
    raw: list[tuple[int, int]] = []
    for chunk in (c.strip() for c in text.replace("\n", ";").split(";")):
        if not chunk:
            continue
        match = _WINDOW.match(chunk)
        if not match:
            raise OffPeakConfigError(f"okno {chunk!r} není ve tvaru 'Mon-Fri 04:00-06:00'")
        start = _minutes(match["start"], allow_24=False)
        end = _minutes(match["end"], allow_24=True)
        length = end - start if end > start else end + DAY_MIN - start
        for day in _days(match["days"]):
            begin = day * DAY_MIN + start
            # Úsek přes konec týdne (neděle → pondělí) rozdělit, sloučí se níž.
            if begin + length > WEEK_MIN:
                raw.append((begin, WEEK_MIN))
                raw.append((0, begin + length - WEEK_MIN))
            else:
                raw.append((begin, begin + length))
    if not raw:
        return []
    raw.sort()
    merged = [list(raw[0])]
    for begin, end in raw[1:]:
        if begin <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([begin, end])
    if merged[0] == [0, WEEK_MIN]:
        return [(0, WEEK_MIN)]
    # Okno přes konec týdne (pátek večer → pondělí ráno) je jedno, ne dvě.
    if len(merged) > 1 and merged[0][0] == 0 and merged[-1][1] == WEEK_MIN:
        first = merged.pop(0)
        merged[-1][1] = WEEK_MIN + first[1]
    return [(begin, end) for begin, end in merged]


@dataclass(frozen=True)
class OffPeak:
    windows: list[tuple[int, int]]
    start_delay: int = 15
    end_margin: int = 60
    tick: int = 15

    @classmethod
    def from_env(cls, environ) -> "OffPeak | None":
        """None = poskytovatel špičku nemá, běh smí začít kdykoli."""
        text = (environ.get("KC_OFFPEAK_WINDOWS") or "").strip().strip('"').strip("'")
        if not text:
            return None
        try:
            delay = int(environ.get("KC_OFFPEAK_START_DELAY_MIN", 15))
            margin = int(environ.get("KC_OFFPEAK_END_MARGIN_MIN", 60))
            tick = int(environ.get("KC_OFFPEAK_TICK_MIN", 15))
        except ValueError as error:
            raise OffPeakConfigError(f"KC_OFFPEAK_*_MIN: {error}") from error
        if delay < 0 or margin < 0:
            raise OffPeakConfigError("KC_OFFPEAK_START_DELAY_MIN/END_MARGIN_MIN nesmí být záporné")
        if tick <= 0 or DAY_MIN % tick:
            raise OffPeakConfigError("KC_OFFPEAK_TICK_MIN musí dělit 1440 (minuty dne), jako OnCalendar")
        return cls(parse_windows(text), delay, margin, tick)

    def _slots(self) -> list[tuple[int, int]]:
        """Kdy smí běh začít, v minutách od pondělí 00:00: (první tik po odkladu, poslední minuta,
        ve které tik ještě vyhoví). Poslední minuta je nejvýš minuta před koncem okna, takže konec
        je výlučný i při nulové rezervě. Úsek bez jediného tiku vypadne."""
        if self.windows == [(0, WEEK_MIN)]:
            return [(0, WEEK_MIN)]
        slots = []
        for begin, end in self.windows:
            first = -(-(begin + self.start_delay) // self.tick) * self.tick
            latest = end - max(self.end_margin, 1)
            if first <= latest:
                slots.append((first, latest))
        return slots

    def allows(self, now: datetime) -> bool:
        now = now.astimezone(timezone.utc)
        minute = now.weekday() * DAY_MIN + now.hour * 60 + now.minute
        return any(begin <= m <= latest for begin, latest in self._slots() for m in (minute, minute + WEEK_MIN))

    def next_start(self, now: datetime) -> datetime | None:
        """Nejbližší tik, ve kterém běh smí začít (pro log); None = nikdy (do žádného okna po
        odkladu a před rezervou nepadne tik)."""
        slots = self._slots()
        if not slots:
            return None
        now = now.astimezone(timezone.utc).replace(second=0, microsecond=0)
        monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0)
        # Začátek posunutý odkladem může přetéct za konec týdne — proto i předchozí týden.
        candidates = [monday + timedelta(minutes=begin + week * WEEK_MIN)
                      for begin, _ in slots for week in (-1, 0, 1)]
        return min((c for c in candidates if c >= now), default=None)

    def describe(self) -> str:
        def fmt(minute: int) -> str:
            minute %= WEEK_MIN
            return f"{DAYS[minute // DAY_MIN]} {minute % DAY_MIN // 60:02d}:{minute % 60:02d}"
        if self.windows == [(0, WEEK_MIN)]:
            return "celý týden"
        return "; ".join(f"{fmt(b)}–{fmt(e)}" for b, e in self.windows)
