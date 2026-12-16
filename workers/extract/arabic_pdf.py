"""استخراج نص عربي سليم من PDF.

pdftotext يعكس رباط "لا" (فيكتب "هللا" و"إسالمه")، لذلك نقرأ الحروف بترتيبها
البصري عبر pdfminer (رخصة MIT) حيث يبقى الرباط حرفاً واحداً، ثم نعيد ترتيب السطر
منطقياً ونحوّل أشكال العرض العربية إلى حروفها الأصلية.
الصفحات التي فيها حروف غير قابلة للفك (مثل خطوط المصحف) تُعلَّم لـ OCR والمراجعة البشرية.
"""
from __future__ import annotations
import re
import unicodedata
from dataclasses import dataclass, field

from pdfminer.high_level import extract_pages
from pdfminer.layout import LAParams, LTChar, LTTextContainer, LTTextLine

ARABIC_RE = re.compile(r"[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]")
PRESENTATION_RE = re.compile(r"[ﭐ-﷿ﹰ-﻿]")
LTR_RUN_RE = re.compile(r"[0-9A-Za-z٠-٩][0-9A-Za-z٠-٩.,:/%\-]*")
BIDI_CONTROLS = re.compile(r"[‎‏‪-‮⁦-⁩]")
# رموز نحافظ عليها كما هي (لا نفكّها بـ NFKC)
KEEP = {"ﷺ": "ﷺ", "ﷻ": "ﷻ"}  # ﷺ ﷻ
SPECIAL = {"ﷲ": "الله"}
MIRROR = str.maketrans({"(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "«": "»", "»": "«", "﴾": "﴿", "﴿": "﴾", "<": ">", ">": "<"})


def _clusters_visual(s: str) -> list[str]:
    """في الترتيب البصري تأتي الحركة قبل حرفها، فنلحقها بالحرف التالي."""
    out: list[str] = []
    pending = ""
    for ch in s:
        if unicodedata.combining(ch):
            pending += ch
        elif ch == " " and pending:
            continue  # مسافة زائدة أدرجها المستخرج بين الحركة وحرفها
        else:
            out.append(ch + pending)
            pending = ""
    if pending and out:
        out[-1] += pending
    return out


def _normalize_forms(s: str) -> str:
    def fix(m: re.Match) -> str:
        c = m.group(0)
        if c in KEEP:
            return KEEP[c]
        if c in SPECIAL:
            return SPECIAL[c]
        return unicodedata.normalize("NFKC", c)
    return PRESENTATION_RE.sub(fix, s)


def visual_to_logical(line: str) -> str:
    """يعكس سطراً عربياً مخزّناً بالترتيب البصري، مع إبقاء الأرقام واللاتينية بترتيبها."""
    if not ARABIC_RE.search(line):
        return line
    rev = "".join(reversed(_clusters_visual(line))).translate(MIRROR)
    rev = LTR_RUN_RE.sub(lambda m: m.group(0)[::-1], rev)
    return rev


_STRIP = re.compile(r"[\u064B-\u0652\u0670\u0640اأإآلى]")


def _skeleton(w: str) -> str:
    """هيكل الكلمة بلا حركات ولا ألف ولا لام: يجعل المقارنة مع pdftotext محايدة لمشكلة رباط لا."""
    return _STRIP.sub("", unicodedata.normalize("NFKC", w))


def orientation_by_vocab(line: str, vocab: set[str]) -> bool | None:
    """يقارن الكلمات بقاموس الصفحة من pdftotext (ترتيبه منطقي). True = السطر بصري."""
    words = [w for w in re.findall(r"[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]+", line)]
    if not words or not vocab:
        return None
    fwd = sum(1 for w in words if (k := _skeleton(w)) and k in vocab)
    rev = sum(1 for w in words if (k := _skeleton(visual_to_logical(w))) and k in vocab)
    if fwd == rev:
        return None
    return rev > fwd


def looks_visual(line: str) -> bool:
    """هل السطر مخزّن بصرياً؟ أشكال العرض أو بدايات كلمات بحرف نهائي تدل على ذلك."""
    if PRESENTATION_RE.search(line):
        return True
    words = [w for w in line.split() if ARABIC_RE.search(w)]
    if not words:
        return False
    # "ال" التعريف في آخر الكلمة بدل أولها علامة قوية على الترتيب البصري
    rev_article = sum(1 for w in words if w.endswith("لا") and len(w) > 3)
    fwd_article = sum(1 for w in words if w.startswith("ال") and len(w) > 3)
    return rev_article > fwd_article


@dataclass
class PageText:
    page_no: int
    lines: list[str] = field(default_factory=list)
    bad_ratio: float = 0.0
    garbled_lines: list[int] = field(default_factory=list)

    @property
    def text(self) -> str:
        return "\n".join(self.lines)

    @property
    def needs_ocr(self) -> bool:
        return self.bad_ratio > 0.02 or bool(self.garbled_lines) or len(self.text.strip()) < 20


def _pdftotext_vocab(path: str, page_no: int) -> set[str]:
    import subprocess
    try:
        out = subprocess.run(["pdftotext", "-f", str(page_no), "-l", str(page_no), path, "-"],
                             capture_output=True, text=True, timeout=60).stdout
    except Exception:
        return set()
    out = BIDI_CONTROLS.sub("", out)
    return {k for w in re.findall(r"[\u0600-\u06FF]+", out) if len(k := _skeleton(w)) >= 2}


def _line_text(line: LTTextLine) -> str:
    """إذا كان في السطر مسافات حقيقية، نتجاهل المسافات التي يقدّرها pdfminer (تقع خطأً بين الحركة وحرفها)."""
    items = list(line)
    has_real_space = any(isinstance(c, LTChar) and c.get_text() == " " for c in items)
    return "".join(c.get_text() for c in items
                   if isinstance(c, LTChar) or not has_real_space or c.get_text() not in (" ",))


GARBLED_RE = re.compile(r"(?:[\u064B-\u0652\u06D6-\u06ED]\s*){3,}")


def extract(path: str) -> list[PageText]:
    pages: list[PageText] = []
    params = LAParams(line_margin=0.3, char_margin=2.0)
    for i, layout in enumerate(extract_pages(path, laparams=params), start=1):
        boxes = [el for el in layout if isinstance(el, LTTextContainer)]
        # ترتيب القراءة العربي: من الأعلى للأسفل، ثم من اليمين لليسار
        boxes.sort(key=lambda b: (-round(b.y1 / 8), -b.x1))
        pt = PageText(page_no=i)
        vocab = _pdftotext_vocab(path, i)
        bad = total = 0
        for box in boxes:
            for line in box:
                if not isinstance(line, LTTextLine):
                    continue
                raw = BIDI_CONTROLS.sub("", _line_text(line).rstrip("\n"))
                total += len(raw)
                bad += raw.count("\x00") + len(re.findall(r"[-�]", raw))
                raw = raw.replace("\x00", "")
                if not raw.strip():
                    continue
                vis = orientation_by_vocab(raw, vocab)
                if vis is None:
                    vis = looks_visual(raw)
                fixed = visual_to_logical(raw) if vis else raw
                fixed = re.sub(r" +([\u064B-\u0652])", r"\1", _normalize_forms(fixed)).strip()
                if GARBLED_RE.search(fixed):
                    pt.garbled_lines.append(len(pt.lines))
                pt.lines.append(fixed)
        pt.bad_ratio = bad / total if total else 0.0
        pages.append(pt)
    return pages


if __name__ == "__main__":
    import sys
    for p in extract(sys.argv[1]):
        if len(sys.argv) > 2 and str(p.page_no) not in sys.argv[2].split(","):
            continue
        print(f"--- صفحة {p.page_no} (نسبة الحروف التالفة {p.bad_ratio:.1%}{' ← تحتاج OCR' if p.needs_ocr else ''})")
        print(p.text)
