"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OriginRef, WorkingCopy, collectRefs, newBlockId, plainText } from "./origin-nodes";
import SourcePicker, { type PickedNode } from "./source-picker";
import { saveVersion } from "@/app/(app)/projects/actions";

type Props = {
  docId: string; version: number; content: unknown; canEdit: boolean;
  bags: { id: string; title: string }[]; defaultBagId: string | null;
};

export default function DocEditor({ docId, version, content, canEdit, bags, defaultBagId }: Props) {
  const router = useRouter();
  const [base, setBase] = useState(version);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [showPicker, setShowPicker] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    editable: canEdit,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      TextAlign.configure({ types: ["heading", "paragraph"], defaultAlignment: "right" }),
      Placeholder.configure({ placeholder: "اكتبي هنا، أو اسحبي نشاطاً من الحقيبة الأصلية..." }),
      OriginRef, WorkingCopy,
    ],
    content: content as object,
    editorProps: { attributes: { class: "prose-editor min-h-[60vh] outline-none", dir: "rtl" } },
    onUpdate: () => setDirty(true),
  });

  const insertNodes = (nodes: PickedNode[], source: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent(nodes.map((n) => ({
      type: "originRef",
      attrs: { blockId: newBlockId(), nodeIds: [n.id], text: n.text, nodeType: n.node_type, protected: n.is_protected, source },
    }))).run();
    setShowPicker(false);
  };

  const save = () => {
    if (!editor) return;
    const note = window.prompt("وصف مختصر لهذا الإصدار (اختياري)") ?? "";
    // ProseMirror يبني الخصائص بكائنات بلا prototype، ومُسلسِل Server Actions يُسقطها؛ نحوّلها إلى JSON عادي
    const json = JSON.parse(JSON.stringify(editor.getJSON()));
    start(async () => {
      const res = await saveVersion(docId, json, plainText(json), note, collectRefs(json), base);
      if (res.error) setStatus({ error: res.error });
      else { setBase(res.version!); setDirty(false); setStatus({ ok: `حُفظ الإصدار ${res.version}` }); router.refresh(); }
    });
  };

  const btn = (label: string, action: () => void, active = false) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={action}
      className={`rounded px-2 py-1 text-sm hover:bg-stone-100 ${active ? "bg-stone-200 font-bold" : ""}`}>{label}</button>
  );

  return (
    <div className="space-y-3">
      {canEdit && editor && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-lg border border-stone-200 bg-white p-2 shadow-sm">
          {btn("عريض", () => editor.chain().focus().toggleBold().run(), editor.isActive("bold"))}
          {btn("مائل", () => editor.chain().focus().toggleItalic().run(), editor.isActive("italic"))}
          {btn("عنوان", () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 }))}
          {btn("عنوان فرعي", () => editor.chain().focus().toggleHeading({ level: 3 }).run(), editor.isActive("heading", { level: 3 }))}
          {btn("• قائمة", () => editor.chain().focus().toggleBulletList().run(), editor.isActive("bulletList"))}
          {btn("١. قائمة", () => editor.chain().focus().toggleOrderedList().run(), editor.isActive("orderedList"))}
          {btn("يمين", () => editor.chain().focus().setTextAlign("right").run())}
          {btn("وسط", () => editor.chain().focus().setTextAlign("center").run())}
          {btn("تراجع", () => editor.chain().focus().undo().run())}
          <span className="mx-2 h-5 w-px bg-stone-300" />
          <button type="button" className="btn-ghost !py-1 text-sm" onClick={() => setShowPicker((v) => !v)}>🔗 سحب من الحقيبة</button>
          <span className="flex-1" />
          {status.ok && !dirty && <span className="text-sm text-brand">{status.ok}</span>}
          {dirty && <span className="text-sm text-stone-500">تغييرات غير محفوظة</span>}
          <button type="button" className="btn !py-1 text-sm" disabled={pending || !dirty} onClick={save}>{pending ? "جارٍ الحفظ..." : "حفظ إصدار"}</button>
        </div>
      )}
      {status.error && <p className="rounded bg-red-50 p-3 text-sm text-red-800">{status.error}</p>}
      {showPicker && <SourcePicker bags={bags} defaultBagId={defaultBagId} onInsert={insertNodes} onClose={() => setShowPicker(false)} />}
      <div className="card"><EditorContent editor={editor} /></div>
    </div>
  );
}
