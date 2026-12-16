"use client";
import { useState, useTransition } from "react";
import { decideSuggestion, requestAnalysis } from "../review-actions";

export type Suggestion = { id: string; kind: string; payload: Record<string, unknown>; status: string };
type Run = { status: string; error: string | null; cost_usd: number | null; created_at: string } | null;

const kindLabel: Record<string, string> = {
  summary: "ملخص مقترح", value: "قيمة تربوية", tag: "وسم", age_group: "فئة عمرية", activity_type: "نشاط",
};

function describe(s: Suggestion) {
  const p = s.payload as { label?: string; text?: string; title?: string; type?: string; page?: number; evidence_pages?: number[] };
  if (s.kind === "summary") return p.text;
  if (s.kind === "activity_type") return `${p.type}: ${p.title}${p.page ? ` (ص${p.page})` : ""}`;
  if (s.kind === "value" && p.evidence_pages?.length) return `${p.label} (ص${p.evidence_pages.join("، ")})`;
  return p.label;
}

export default function Suggestions({ bagId, items, run }: { bagId: string; items: Suggestion[]; run: Run }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string>();
  const pendingItems = items.filter((s) => s.status === "pending");
  const busy = run?.status === "queued" || run?.status === "running";
  const applies = (k: string) => ["tag", "value", "age_group", "summary"].includes(k);

  return (
    <section className="card">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">اقتراحات الذكاء الاصطناعي</h2>
          <p className="text-sm text-stone-500">اقتراحات للفهرسة فقط. لا يُطبَّق شيء إلا بقبولك، ولا يمسّ أي اقتراح نصّ الأصل.</p>
        </div>
        <button className="btn shrink-0" disabled={pending || busy}
          onClick={() => start(async () => { const r = await requestAnalysis(bagId); setMsg(r.error); })}>
          {busy ? "التحليل جارٍ..." : "تحليل الحقيبة"}
        </button>
      </div>
      {msg && <p className="mb-2 text-sm text-red-700">{msg}</p>}
      {run?.status === "failed" && <p className="mb-2 rounded bg-red-50 p-2 text-sm text-red-800">تعذّر آخر تحليل: {run.error}</p>}
      {pendingItems.length ? (
        <ul className="divide-y divide-stone-100">
          {pendingItems.map((s) => (
            <li key={s.id} className="flex items-start justify-between gap-4 py-2 text-sm">
              <div>
                <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-700">{kindLabel[s.kind] ?? s.kind}</span>
                {describe(s)}
              </div>
              <div className="flex shrink-0 gap-3">
                <button className="text-brand underline" disabled={pending}
                  onClick={() => start(() => decideSuggestion(s.id, true, bagId))}>{applies(s.kind) ? "قبول وتطبيق" : "قبول"}</button>
                <button className="text-stone-500 underline" disabled={pending}
                  onClick={() => start(() => decideSuggestion(s.id, false, bagId))}>رفض</button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-stone-500">لا توجد اقتراحات بانتظار قرارك.</p>}
    </section>
  );
}
