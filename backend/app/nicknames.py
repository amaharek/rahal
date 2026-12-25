"""Nicknames that are safe to show to everyone, in all 8 languages (R-34)."""

import re
import unicodedata
from functools import lru_cache
from itertools import groupby
from pathlib import Path

SHORTEST, LONGEST = 2, 20
# Nobody gets to look like us.
RESERVED = {"rahal", "admin", "administrator", "moderator", "support", "رحال", "ادمن", "المشرف"}
# Short, but never part of an innocent word.
ANYWHERE = {"fuck", "cunt", "nigg"}
LOOKALIKES = str.maketrans("013457@$!ٱىیةکہھ", "oieastasiاييهكهه")


def _plain(text: str) -> str:
    """Lower case, with no accents, vowel marks, look-alike digits or stretched letters."""
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c) and c != "ـ")
    return text.translate(LOOKALIKES)


def _squeeze(text: str) -> str:
    return "".join(letter for letter, _ in groupby(text))


def _letters(text: str) -> str:
    return "".join(c for c in text if c.isalpha())


@lru_cache
def _blocked() -> tuple[frozenset[str], frozenset[str], frozenset[str]]:
    lines = (Path(__file__).parent / "blocked_words.txt").read_text("utf-8").splitlines()
    words = {_letters(_plain(w)) for w in lines if w and not w.startswith("#")} - {""}
    squeezed = {_squeeze(w) for w in words}
    # Long words are looked for anywhere. Short ones only on their own, or Hassan couldn't play.
    return (
        frozenset(words),
        frozenset(w for w in squeezed if len(w) >= 4),
        frozenset({w for w in squeezed if len(w) >= 6} | ANYWHERE),
    )


def _is_rude(text: str) -> bool:
    whole, squeezed, anywhere = _blocked()
    plain = _plain(text)
    words = [w for w in re.split(r"[^\w]|_|\d", plain) if w]
    words = [*words, *(w.removeprefix("ال") for w in words), _letters(plain)]
    joined = _squeeze(_letters(plain))
    return (
        any(w in whole or w in RESERVED for w in words)
        or any(_squeeze(w) in squeezed for w in words)
        or any(w in joined for w in anywhere)
    )


def tidy(text: str) -> str | None:
    """The nickname as it will be shown, or None if it can't be used."""
    name = " ".join(unicodedata.normalize("NFC", text).split())
    # Letters, marks and digits of any script. No control or direction characters, and no emoji.
    fine = all(unicodedata.category(c)[0] in "LMN" or c in " -_.'\u200c" for c in name)
    if not SHORTEST <= len(name) <= LONGEST or not fine or not _letters(name):
        return None
    return None if _is_rude(name) else name
