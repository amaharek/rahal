"""The first letter of a name, for the third hint (R-29)."""

import re
import unicodedata

MARKS = re.compile(r"[\u064B-\u065F\u0670\u0640]")
SOFTEN = str.maketrans("أإآٱ", "اااا")


def initial(name: str, lang: str) -> str:
    """Skips the Arabic "ال": otherwise الأردن and الجزائر would give the same letter."""
    text = MARKS.sub("", unicodedata.normalize("NFKC", name)).strip()
    if lang == "ar" and text.startswith("ال") and len(text) > 4:
        text = text[2:]
    first = next((c for c in text if c.isalpha()), text[:1])
    if lang == "tr" and first == "i":
        return "İ"
    return first.translate(SOFTEN).upper()
