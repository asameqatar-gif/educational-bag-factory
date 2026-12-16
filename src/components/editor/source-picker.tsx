"use client";
import { useEffect, useMemo, useState } from "react";
import { listBagFiles, listFileNodes } from "@/app/(app)/projects/actions";

export type PickedNode = { id: string; node_type: string; page_no: number | null; text: string; is_protected: boolean; reviewed: boolean; confidence: number | null };

export default function SourcePicker({ bags, defaultBagId, onInsert, onClose }: {
  bags: { id: string; title: string }[]; defaultBagId: string | null;
  onInsert: (nodes: PickedNode[], source: string) => void; onClose: () => void;
}) {
  const [bagId, setBagId] = useState(defaultBagId ?? bags[0]?.id ?? "");
  const [files, setFiles] = useState<{ id: string; folder_path: string; file_name: string }[]>([]);
  const [fileId, setFileId] = useState("");
  const [nodes, setNodes] = useState<PickedNode[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loadedFor, setLoadedFor] = useState("");

  useEffect(() => {
    if (!bagId) return;
    let live = true;
    listBagFiles(bagId).then((f) => { if (live) { setFiles(f); setFileId(f[0]?.id ?? ""); } });
    return () => { live = false; };
  }, [bagId]);

  useEffect(() => {
    if (!fileId) return;
    let live = true;
    listFileNodes(fileId).then((n) => { if (live) { setNodes(n as PickedNode[]); setSelected(new Set()); setLoadedFor(fileId); } });
    return () => { live = false; };
  }, [fileId]);

  const pages = useMemo(() => {
    const m = new Map<number, PickedNode[]>();
    for (const n of nodes) m.set(n.page_no ?? 0, [...(m.get(n.page_no ?? 0) ?? []), n]);
    return [...m.entries()];
  }, [nodes]);

  const toggle = (ids: string[], on: boolean) => setSelected((prev) => {
    const s = new Set(prev); ids.forEach((id) => (on ? s.add(id) : s.delete(id))); return s;
  });
  const file = files.find((f) => f.id === fileId);
  const source = file ? `${file.file_name}` : "";

  return (
    <div className="card border-teal-300">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={bagId} onChange={(e) => setBagId(e.target.value)}>
          {bags.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
        <select className="input !w-auto max-w-md" value={fileId} onChange={(e) => setFileId(e.target.value)}>
          {files.map((f) => <option key={f.id} value={f.id}>{f.folder_path ? `${f.folder_path}/` : ""}{f.file_name}</option>)}
        </select>
        <span className="flex-1" />
        <button className="btn !py-1 text-sm" disabled={!selected.size}
          onClick={() => onInsert(nodes.filter((n) => selected.has(n.id)), source)}>
          إدراج {selected.size ? selected.size.toLocaleString("ar") : ""} كإشارة إلى الأصل
        </button>
        <button className="btn-ghost !py-1 text-sm" onClick={onClose}>إغلاق</button>
      </div>
      <p className="mb-2 text-xs text-stone-500">الإدراج لا ينسخ الأصل: تظهر الكتلة مرتبطة به، ويمكنك لاحقاً تحويل غير المحمي منها إلى نسخة عمل.</p>
      {fileId && loadedFor !== fileId ? <p className="text-sm text-stone-400">جارٍ التحميل...</p> : (
        <div className="max-h-96 space-y-3 overflow-auto">
          {pages.map(([page, list]) => {
            const all = list.every((n) => selected.has(n.id));
            return (
              <div key={page}>
                <label className="mb-1 flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" checked={all} onChange={(e) => toggle(list.map((n) => n.id), e.target.checked)} />
                  صفحة {page.toLocaleString("ar")} (تحديد الكل)
                </label>
                <ul className="mr-6 space-y-0.5 text-sm">
                  {list.map((n) => (
                    <li key={n.id}>
                      <label className="flex items-start gap-2">
                        <input className="mt-1.5" type="checkbox" checked={selected.has(n.id)} onChange={(e) => toggle([n.id], e.target.checked)} />
                        <span className={(n.confidence ?? 1) < 0.5 && !n.reviewed ? "text-red-700" : ""}>
                          {n.is_protected && "🔒 "}{n.text}
                          {(n.confidence ?? 1) < 0.5 && !n.reviewed && <span className="text-xs"> (لم يُراجع، قد لا يطابق الأصل)</span>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!pages.length && <p className="text-sm text-stone-500">لا يوجد نص مستخرج لهذا الملف بعد.</p>}
        </div>
      )}
    </div>
  );
}
