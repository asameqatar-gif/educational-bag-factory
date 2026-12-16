"""عامل استخراج النصوص: يسحب المهام من file_jobs ويكتب content_nodes.

لا يعدّل الأصل أبداً: يقرأ الملف من حاوية originals ويكتب طبقة قراءة مشتقة.
التشغيل: DATABASE_URL=... SUPABASE_URL=... SUPABASE_SECRET_KEY=... python worker.py [--once]
"""
from __future__ import annotations
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import psycopg

from arabic_pdf import extract as extract_pdf

DB = os.environ["DATABASE_URL"]
SB_URL = os.environ["SUPABASE_URL"].rstrip("/")
SB_KEY = os.environ["SUPABASE_SECRET_KEY"]

VERSE_RE = re.compile(r"[﴾﴿]|قال تعالى|قوله تعالى")
REF_RE = re.compile(r"^\s*\[[^\]]{2,40}:\s*[\d٠-٩]+(?:\s*[-–]\s*[\d٠-٩]+)?\]\s*$")
HADITH_RE = re.compile(r"قال رسول الله|قال النبي|عن النبي|رواه (?:البخاري|مسلم|الترمذي|أبو داود|النسائي|ابن ماجه|أحمد)")
QUOTE_RE = re.compile(r"«[^»]{8,}»")


def classify(line: str) -> tuple[str, bool]:
    if REF_RE.match(line):
        return "reference", True
    if VERSE_RE.search(line):
        return "verse", True
    if HADITH_RE.search(line):
        return "hadith", True
    if QUOTE_RE.search(line):
        return "quote", True
    if len(line) <= 40 and not re.search(r"[.،؛؟!]$", line):
        return "heading", False
    return "paragraph", False


def download(storage_path: str, dest: Path) -> None:
    req = urllib.request.Request(f"{SB_URL}/storage/v1/object/originals/{storage_path}",
                                 headers={"Authorization": f"Bearer {SB_KEY}", "apikey": SB_KEY})
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)


def ocr_image(img: Path) -> tuple[str, float]:
    tsv = subprocess.run(["tesseract", str(img), "-", "-l", "ara+eng", "--psm", "4", "tsv"],
                         capture_output=True, text=True, timeout=300).stdout
    confs, lines, cur, last_key = [], [], [], None
    for row in tsv.splitlines()[1:]:
        cols = row.split("\t")
        if len(cols) < 12 or not cols[11].strip():
            continue
        key = (cols[2], cols[3], cols[4])
        if last_key and key != last_key:
            lines.append(" ".join(cur)); cur = []
        cur.append(cols[11]); last_key = key
        if float(cols[10]) >= 0:
            confs.append(float(cols[10]))
    if cur:
        lines.append(" ".join(cur))
    return "\n".join(lines), (sum(confs) / len(confs) / 100 if confs else 0.0)


def ocr_pdf_page(pdf: Path, page_no: int, tmp: Path) -> tuple[str, float]:
    prefix = tmp / f"p{page_no}"
    subprocess.run(["pdftoppm", "-f", str(page_no), "-l", str(page_no), "-r", "300", "-png", "-singlefile",
                    str(pdf), str(prefix)], check=True, timeout=300)
    return ocr_image(prefix.with_suffix(".png"))


def to_pdf(src: Path, tmp: Path) -> Path:
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(tmp), str(src)],
                   check=True, capture_output=True, timeout=600)
    return tmp / (src.stem + ".pdf")


def insert_node(cur, file_id, parent, ntype, ord_, page, text, method, conf, protected):
    cur.execute(
        """insert into public.content_nodes(bag_file_id, parent_id, node_type, ord, page_no, text,
               extraction_method, confidence, is_protected)
           values (%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""",
        (file_id, parent, ntype, ord_, page, text, method, conf, protected))
    return cur.fetchone()[0]


def process_pdf(cur, file_id, pdf: Path, tmp: Path, method_prefix: str = "") -> dict:
    pages = extract_pdf(str(pdf))
    ord_ = 0
    stats = {"pages": len(pages), "ocr_pages": 0, "protected": 0, "needs_review": 0}
    for p in pages:
        page_id = insert_node(cur, file_id, None, "page", ord_, p.page_no, "", method_prefix + "pdfminer", None, False)
        ord_ += 1
        for i, line in enumerate(p.lines):
            ntype, prot = classify(line)
            garbled = i in p.garbled_lines
            conf = 0.2 if garbled else (0.9 if p.bad_ratio == 0 else 0.7)
            insert_node(cur, file_id, page_id, ntype, ord_, p.page_no, line, method_prefix + "pdfminer", conf, prot)
            ord_ += 1
            stats["protected"] += prot
            stats["needs_review"] += garbled
        if p.needs_ocr:
            text, conf = ocr_pdf_page(pdf, p.page_no, tmp)
            insert_node(cur, file_id, page_id, "other", ord_, p.page_no, text, "ocr", conf, False)
            ord_ += 1
            stats["ocr_pages"] += 1
    return stats


def process_job(conn, job) -> dict:
    job_id, file_id, storage_path, kind, name = job
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        src = tmp / ("src" + (Path(name).suffix or ".bin"))
        download(storage_path, src)
        with conn.cursor() as cur:
            cur.execute("delete from public.content_nodes where bag_file_id = %s and reviewed = false "
                        "and not exists (select 1 from public.content_node_corrections c where c.node_id = content_nodes.id)",
                        (file_id,))
            if kind == "pdf":
                return process_pdf(cur, file_id, src, tmp)
            if kind in ("docx", "pptx", "xlsx"):
                return process_pdf(cur, file_id, to_pdf(src, tmp), tmp, "soffice+")
            if kind == "image":
                text, conf = ocr_image(src)
                for i, line in enumerate(l for l in text.splitlines() if l.strip()):
                    ntype, prot = classify(line)
                    insert_node(cur, file_id, None, ntype, i, 1, line, "ocr", conf, prot)
                return {"ocr_confidence": round(conf, 2)}
            if kind == "text":
                text = src.read_text(encoding="utf-8", errors="replace")
                for i, line in enumerate(l for l in text.splitlines() if l.strip()):
                    ntype, prot = classify(line)
                    insert_node(cur, file_id, None, ntype, i, None, line, "text", 1.0, prot)
                return {}
            return {"skipped": "الصوت والفيديو يُفرَّغان في مرحلة لاحقة"}


def claim(conn):
    with conn.cursor() as cur:
        cur.execute("""
            update public.file_jobs j set status = 'running', attempts = attempts + 1
             where j.id = (select id from public.file_jobs
                            where status = 'queued' and job_type = 'extract_text' and attempts < 3
                            order by created_at for update skip locked limit 1)
         returning j.id, j.bag_file_id""")
        row = cur.fetchone()
        if not row:
            return None
        cur.execute("select storage_path, kind, file_name from public.bag_files where id = %s", (row[1],))
        f = cur.fetchone()
    conn.commit()
    return (row[0], row[1], *f)


def run(once: bool = False):
    with psycopg.connect(DB) as conn:
        while True:
            job = claim(conn)
            if not job:
                if once:
                    return
                time.sleep(3)
                continue
            try:
                stats = process_job(conn, job)
                with conn.cursor() as cur:
                    cur.execute("update public.file_jobs set status='done', finished_at=now(), error=null where id=%s", (job[0],))
                    cur.execute("insert into public.audit_log(actor, action, entity_type, entity_id, details) "
                                "values (null, 'extract_text', 'bag_file', %s, %s::jsonb)",
                                (str(job[1]), __import__("json").dumps(stats, ensure_ascii=False)))
                conn.commit()
                print(f"✓ {job[4]}: {stats}", flush=True)
            except Exception as e:  # noqa: BLE001
                conn.rollback()
                with conn.cursor() as cur:
                    cur.execute("update public.file_jobs set status = case when attempts >= 3 then 'failed'::job_status "
                                "else 'queued'::job_status end, error=%s where id=%s", (str(e)[:2000], job[0]))
                conn.commit()
                print(f"✗ {job[4]}: {e}", file=sys.stderr, flush=True)


if __name__ == "__main__":
    run(once="--once" in sys.argv)
