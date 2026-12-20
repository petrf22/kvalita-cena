"""Leták → obrázky stránek (JPEG). Tytéž obrázky dostane model i moderátor — výřezy položek
(bbox) jsou relativní k nim (.claude/rules/letaky.md).

PDF renderuje pypdfium2 (Apache-2.0 / BSD-3, PDFium), obrázky zmenšuje Pillow (MIT-CMU).
Žádná GPL knihovna (CLAUDE.md, „Pouze svobodné licence").
"""

from __future__ import annotations

import io

MAX_WIDTH = 1600
JPEG_QUALITY = 85


def _encode(image) -> bytes:
    from PIL import Image

    if image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    if image.width > MAX_WIDTH:
        image = image.resize((MAX_WIDTH, round(image.height * MAX_WIDTH / image.width)), Image.LANCZOS)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True)
    return out.getvalue()


def render(content: bytes, kind: str, max_pages: int) -> list[bytes]:
    """Stránky jako JPEG, nejvýš max_pages (víc je chyba letáku, ne důvod zpracovat půlku)."""
    if kind == "pdf":
        import pypdfium2 as pdfium

        pdf = pdfium.PdfDocument(content)
        try:
            if len(pdf) > max_pages:
                raise ValueError(f"leták má {len(pdf)} stránek, víc než {max_pages}")
            pages = []
            for index in range(len(pdf)):
                page = pdf[index]
                width_pt = page.get_width() or 595
                # Šířka ~MAX_WIDTH px bez ohledu na formát stránky (A4 i široký spread).
                bitmap = page.render(scale=MAX_WIDTH / width_pt)
                pages.append(_encode(bitmap.to_pil()))
            return pages
        finally:
            pdf.close()
    from PIL import Image

    with Image.open(io.BytesIO(content)) as image:
        return [_encode(image)]
