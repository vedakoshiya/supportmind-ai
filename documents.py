"""Convert a selectable-text PDF into reviewable page excerpts."""
import re
from collections import Counter
from pathlib import Path
from threading import Lock

import pymupdf

_pdf_lock = Lock()
STOP = set("the for and are can with from your that you our this will have into they their".split())


def excerpts(raw, filename):
    if not raw.startswith(b"%PDF-") or len(raw) > 5 * 1024 * 1024:
        raise ValueError("Choose a PDF up to 5 MB.")
    name = Path(filename.replace("\\", "/")).stem[:42].strip() or "Document"
    result = []
    # The PDF library must not be used by concurrent threads.
    with _pdf_lock, pymupdf.open(stream=raw, filetype="pdf") as doc:
        if doc.needs_pass or len(doc) > 25:
            raise ValueError("Use an unlocked PDF with at most 25 pages.")
        for page in doc:
            text = " ".join(page.get_text(sort=True).split())
            if not text:
                continue
            # Keep each candidate short enough to review before adding it.
            part = 0
            while text:
                if len(result) >= 60:
                    raise ValueError("Split the document into fewer sections and try again.")
                part += 1
                end = len(text)
                if end > 1200:
                    end = text.rfind(". ", 500, 1200) + 1 or text.rfind(" ", 500, 1200)
                    if end < 1:
                        end = 1200
                passage, text = text[:end].strip(), text[end:].strip()
                words = Counter(w for w in re.findall(r"[a-z]{3,}", passage.lower())
                                if w not in STOP)
                terms = " ".join(w for w, _ in words.most_common(10))[:120]
                result.append(dict(title=f"{name} · p. {page.number + 1}.{part}",
                                   terms=terms or name, answer=passage))
    if not result:
        raise ValueError("No readable text. Use a PDF with selectable text.")
    return result
