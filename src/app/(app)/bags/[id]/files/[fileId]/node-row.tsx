"use client";
import { useState, useTransition } from "react";
import { confirmNode, correctNode } from "../../../review-actions";

type Node = {
  id: string; node_type: string; text: string; extraction_method: string;
  confidence: number | null; reviewed: boolean; is_protected: boolean;
};

export default function NodeRow({ node, label, path }: { node: Node; label: string; path: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(node.text);
  const [pending, start] = useTransition();
  const low = (node.confidence ?? 1) < 0.5;
  const isOcr = node.extraction_method === "ocr";

  const tone = isOcr ? "bg-sky-50 border-sky-200"
    : low && !node.reviewed ? "bg-red-50 border-red-200"
    : node.is_protected && !node.reviewed ? "bg-amber-50 border-amber-200"
    : "border-transparent";

  return (
    <li className={`group rounded-lg border px-3 py-2 ${tone}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600">
          {label}{node.is_protected ? " 🔒" : ""}
        </span>
        {editing ? (
          <div className="flex-1 space-y-2">
            <textarea className="input min-h-20" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex gap-2">
              <button className="btn !py-1 text-sm" disabled={pending}
                onClick={() => start(async () => { await correctNode(node.id, text, "مطابقة الأصل", path); setEditing(false); })}>
                حفظ التصحيح
              </button>
              <button className="btn-ghost !py-1 text-sm" onClick={() => { setText(node.text); setEditing(false); }}>إلغاء</button>
            </div>
            {node.is_protected && <p className="text-xs text-amber-800">نص محمي: انسخيه حرفياً من الأصل دون أي تغيير في المعنى أو الصياغة.</p>}
          </div>
        ) : (
          <p className={`flex-1 whitespace-pre-wrap leading-8 ${isOcr ? "text-sm text-sky-900" : ""}`}>
            {isOcr && <span className="mb-1 block text-xs font-medium">قراءة بديلة بالتعرف الضوئي (للمقارنة فقط):</span>}
            {node.text}
          </p>
        )}
        {!editing && !isOcr && (
          <div className="flex shrink-0 items-center gap-2 text-xs">
            {node.reviewed ? <span className="text-brand">✓ مُراجع</span> : (
              <button className="text-brand underline" disabled={pending}
                onClick={() => start(() => confirmNode(node.id, path))}>مطابق للأصل</button>
            )}
            <button className="text-stone-500 underline" onClick={() => setEditing(true)}>تصحيح</button>
          </div>
        )}
      </div>
    </li>
  );
}
