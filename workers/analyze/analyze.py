"""عامل التحليل بالذكاء الاصطناعي.

يقرأ النص المستخرج لحقيبة ويكتب **اقتراحات** فقط في ai_suggestions (وسوم، قيم، فئات عمرية،
ملخص، أنشطة). لا يكتب أبداً في content_nodes ولا في الأصل؛ القرار للمالكة.
النموذج: Claude Sonnet 5.5 (حسب خطة التكاليف المعتمدة)، مع سقف إنفاق شهري.

التشغيل: DATABASE_URL=... ANTHROPIC_API_KEY=... [AI_MONTHLY_CAP_USD=60] python analyze.py [--once]
"""
from __future__ import annotations
import json
import os
import sys
import time

import anthropic
import psycopg

DB = os.environ["DATABASE_URL"]
MODEL = os.environ.get("AI_ANALYSIS_MODEL", "claude-sonnet-5-5")
PRICE_IN, PRICE_OUT = 2.0 / 1e6, 10.0 / 1e6  # دولار لكل توكن (Sonnet 5.5)
CAP = float(os.environ.get("AI_MONTHLY_CAP_USD", "60"))
MAX_CHARS = 200_000

SYSTEM = """أنت مساعد فهرسة لمكتبة حقائب تربوية عربية.
مهمتك اقتراح بيانات وصفية فقط: وسوم، قيم تربوية، فئات عمرية، ملخص قصير، وأنواع الأنشطة.
قواعد صارمة:
- لا تعيد صياغة النص الأصلي ولا تختصره ولا تصححه، ولا تقترح تغييره.
- لا تنقل آيات أو أحاديث أو اقتباسات بصياغتك؛ أشر إليها برقم الصفحة فقط.
- اختر الفئات العمرية من القائمة المعطاة فقط.
- إذا لم يكن النص كافياً للحكم فقل ذلك في الملخص بدل التخمين."""

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["summary", "values", "tags", "age_groups", "activities"],
    "properties": {
        "summary": {"type": "string", "description": "ملخص وصفي من جملتين أو ثلاث عن موضوع الحقيبة"},
        "values": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                   "required": ["label", "evidence_pages"],
                   "properties": {"label": {"type": "string"},
                                  "evidence_pages": {"type": "array", "items": {"type": "integer"}}}}},
        "tags": {"type": "array", "items": {"type": "string"}},
        "age_groups": {"type": "array", "items": {"type": "string"}},
        "activities": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                       "required": ["type", "title", "page"],
                       "properties": {"type": {"type": "string", "description": "لعب، حوار، تأمل في الوحي، تطبيق عملي، رسالة..."},
                                      "title": {"type": "string"}, "page": {"type": "integer"}}}},
    },
}


def bag_text(cur, bag_id) -> str:
    cur.execute("""
        select f.folder_path, f.file_name, n.page_no, n.text
          from public.content_nodes n join public.bag_files f on f.id = n.bag_file_id
         where f.bag_id = %s and n.node_type <> 'page' and n.extraction_method <> 'ocr'
           and (n.confidence is null or n.confidence >= 0.5 or n.reviewed)
         order by f.folder_path, f.file_name, n.ord""", (bag_id,))
    out, cur_file = [], None
    for folder, name, page, text in cur.fetchall():
        if (folder, name) != cur_file:
            out.append(f"\n### ملف: {folder}/{name}"); cur_file = (folder, name)
        out.append(f"[ص{page}] {text}" if page else text)
    return "\n".join(out)[:MAX_CHARS]


def analyze(client: anthropic.Anthropic, title: str, text: str, ages: list[str]):
    resp = client.beta.messages.create(
        model=MODEL,
        max_tokens=8000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
        system=SYSTEM,
        messages=[{"role": "user", "content":
                   f"عنوان الحقيبة: {title}\nالفئات العمرية المتاحة: {'، '.join(ages)}\n\nالنص المستخرج:\n{text}"}],
    )
    if resp.stop_reason == "refusal":
        raise RuntimeError("رفض النموذج الطلب")
    if resp.stop_reason == "max_tokens":
        raise RuntimeError("انقطع الرد قبل اكتماله")
    body = next(b.text for b in resp.content if b.type == "text")
    return json.loads(body), resp.usage, resp.model


def suggestions(data: dict, ages: list[str]):
    yield "summary", {"text": data["summary"]}
    for v in data["values"]:
        yield "value", {"label": v["label"], "evidence_pages": v["evidence_pages"]}
    for t in data["tags"]:
        yield "tag", {"label": t}
    for a in data["age_groups"]:
        if a in ages:
            yield "age_group", {"label": a}
    for act in data["activities"]:
        yield "activity_type", act


def run(once: bool):
    client = anthropic.Anthropic()
    with psycopg.connect(DB) as conn:
        while True:
            with conn.cursor() as cur:
                cur.execute("""update public.analysis_runs set status='running'
                                where id = (select id from public.analysis_runs where status='queued'
                                            order by created_at for update skip locked limit 1)
                            returning id, bag_id""")
                row = cur.fetchone()
                conn.commit()
            if not row:
                if once:
                    return
                time.sleep(5); continue
            run_id, bag_id = row
            try:
                with conn.cursor() as cur:
                    cur.execute("select usd from public.ai_spend_month")
                    spent = float(cur.fetchone()[0])
                    if spent >= CAP:
                        raise RuntimeError(f"بلغ إنفاق الذكاء الاصطناعي هذا الشهر {spent:.2f} دولار من سقف {CAP:.0f}")
                    cur.execute("select title from public.bags where id=%s", (bag_id,))
                    title = cur.fetchone()[0]
                    cur.execute("select name from public.age_groups order by sort_order")
                    ages = [r[0] for r in cur.fetchall()]
                    text = bag_text(cur, bag_id)
                if len(text) < 200:
                    raise RuntimeError("لا يوجد نص مستخرج كافٍ. انتظري انتهاء الاستخراج أو راجعي الأسطر.")
                data, usage, served = analyze(client, title, text, ages)
                cost = usage.input_tokens * PRICE_IN + usage.output_tokens * PRICE_OUT
                with conn.cursor() as cur:
                    for kind, payload in suggestions(data, ages):
                        cur.execute("insert into public.ai_suggestions(analysis_run_id, bag_id, kind, payload) values (%s,%s,%s,%s)",
                                    (run_id, bag_id, kind, json.dumps(payload, ensure_ascii=False)))
                    cur.execute("""update public.analysis_runs set status='done', model=%s, input_tokens=%s, output_tokens=%s,
                                   cost_usd=%s, finished_at=now() where id=%s""",
                                (served, usage.input_tokens, usage.output_tokens, round(cost, 4), run_id))
                conn.commit()
                print(f"✓ {title}: {cost:.4f} دولار", flush=True)
            except Exception as e:  # noqa: BLE001
                conn.rollback()
                with conn.cursor() as cur:
                    cur.execute("update public.analysis_runs set status='failed', error=%s, finished_at=now() where id=%s",
                                (str(e)[:2000], run_id))
                conn.commit()
                print(f"✗ {e}", file=sys.stderr, flush=True)


if __name__ == "__main__":
    run("--once" in sys.argv)
