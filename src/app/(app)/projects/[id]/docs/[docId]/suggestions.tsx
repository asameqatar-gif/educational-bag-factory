"use client";
import { useState, useTransition } from "react";
import { decideDocSuggestion, suggestEdit } from "../../../actions";

type S = { id: string; proposed_text: string; rationale: string; source: string; base_version: number };

export default function DocSuggestions({ docId, baseVersion, items, canEdit, path }:
  { docId: string; baseVersion: number; items: S[]; canEdit: boolean; path: string }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [why, setWhy] = useState("");
  const [msg, setMsg] = useState<string>();
  return (
    <section className="card">
      <h2 className="mb-1 font-bold">مقترحات التعديل</h2>
      <p className="mb-3 text-xs text-stone-500">المقترح منفصل عن المستند، ولا يُدمج إلا إذا قبله صاحب المشروع ونقله بنفسه.</p>
      <ul className="space-y-3 text-sm">
        {items.map((s) => (
          <li key={s.id} className="rounded-lg bg-stone-50 p-2">
            <p className="whitespace-pre-wrap">{s.proposed_text}</p>
            {s.rationale && <p className="mt-1 text-xs text-stone-500">السبب: {s.rationale}</p>}
            <p className="text-xs text-stone-400">على الإصدار {s.base_version} · {s.source === "ai" ? "ذكاء اصطناعي" : "مستخدم"}</p>
            {canEdit && (
              <div className="mt-1 flex gap-3 text-xs">
                <button className="text-brand underline" disabled={pending} onClick={() => start(() => decideDocSuggestion(s.id, true, path))}>قبول</button>
                <button className="text-stone-500 underline" disabled={pending} onClick={() => start(() => decideDocSuggestion(s.id, false, path))}>رفض</button>
              </div>
            )}
          </li>
        ))}
        {!items.length && <li className="text-stone-500">لا توجد مقترحات.</li>}
      </ul>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-brand">اقتراح تعديل</summary>
        <textarea className="input mt-2 min-h-20" placeholder="النص المقترح" value={text} onChange={(e) => setText(e.target.value)} />
        <input className="input mt-2" placeholder="سبب الاقتراح" value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn mt-2 !py-1 text-sm" disabled={pending || !text.trim()}
          onClick={() => start(async () => { const r = await suggestEdit(docId, baseVersion, null, text, why); setMsg(r.error ?? "أُرسل المقترح"); if (!r.error) { setText(""); setWhy(""); } })}>
          إرسال
        </button>
        {msg && <p className="mt-1 text-xs">{msg}</p>}
      </details>
    </section>
  );
}
