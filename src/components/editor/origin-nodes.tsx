"use client";
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";

const typeLabel: Record<string, string> = {
  heading: "عنوان", paragraph: "فقرة", verse: "آية", hadith: "حديث", quote: "اقتباس", reference: "مرجع", activity: "نشاط",
};

export const newBlockId = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));

/** كتلة «إشارة» إلى الأصل: تعرض نص الأصل كما هو ولا تقبل التحرير. */
function OriginRefView({ node, editor, getPos }: ReactNodeViewProps) {
  const a = node.attrs as { text: string; nodeType: string; protected: boolean; source: string };
  const detach = () => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (pos === undefined) return;
    editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, {
      type: "workingCopy",
      attrs: { blockId: node.attrs.blockId, nodeIds: node.attrs.nodeIds, originalText: a.text, source: a.source },
      content: a.text.split("\n").map((t) => (t ? { type: "paragraph", content: [{ type: "text", text: t }] } : { type: "paragraph" })),
    }).run();
  };
  return (
    <NodeViewWrapper className={`origin-ref my-2 rounded-lg border-r-4 px-3 py-2 ${a.protected ? "border-amber-500 bg-amber-50" : "border-teal-600 bg-teal-50"}`} data-drag-handle>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-stone-600" contentEditable={false}>
        <span>🔗 من الأصل · {typeLabel[a.nodeType] ?? "نص"}{a.protected ? " · 🔒 نص محمي لا يُعدَّل" : ""} · {a.source}</span>
        {!a.protected && editor.isEditable && (
          <button type="button" className="text-brand underline" onClick={detach}>تحويل إلى نسخة عمل قابلة للتعديل</button>
        )}
      </div>
      <p className="whitespace-pre-wrap leading-8" contentEditable={false}>{a.text}</p>
    </NodeViewWrapper>
  );
}

export const OriginRef = Node.create({
  name: "originRef",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      blockId: { default: null },
      nodeIds: { default: [], rendered: false },
      text: { default: "", rendered: false },
      nodeType: { default: "paragraph", rendered: false },
      protected: { default: false, rendered: false },
      source: { default: "", rendered: false },
    };
  },
  parseHTML: () => [{ tag: "div[data-origin-ref]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-origin-ref": "" })],
  addNodeView() {
    return ReactNodeViewRenderer(OriginRefView);
  },
});

/** نسخة عمل: نص قابل للتعديل يحفظ مصدره ونصه الأصلي للمقارنة. */
function WorkingCopyView({ node }: ReactNodeViewProps) {
  const a = node.attrs as { originalText: string; source: string };
  const changed = node.textContent.replace(/\s+/g, " ").trim() !== a.originalText.replace(/\s+/g, " ").trim();
  return (
    <NodeViewWrapper className="working-copy my-2 rounded-lg border border-dashed border-violet-400 px-3 py-2">
      <div className="mb-1 text-xs text-violet-700" contentEditable={false}>
        ✏️ نسخة عمل من الأصل · {a.source} · {changed ? "مُعدَّلة (الأصل محفوظ كما هو)" : "مطابقة للأصل"}
      </div>
      <NodeViewContent className="leading-8" />
      {changed && (
        <details className="mt-1 text-xs text-stone-500" contentEditable={false}>
          <summary className="cursor-pointer">عرض نص الأصل</summary>
          <p className="whitespace-pre-wrap">{a.originalText}</p>
        </details>
      )}
    </NodeViewWrapper>
  );
}

export const WorkingCopy = Node.create({
  name: "workingCopy",
  group: "block",
  content: "paragraph+",
  defining: true,
  addAttributes() {
    return {
      blockId: { default: null },
      nodeIds: { default: [], rendered: false },
      originalText: { default: "", rendered: false },
      source: { default: "", rendered: false },
    };
  },
  parseHTML: () => [{ tag: "div[data-working-copy]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-working-copy": "" }), 0],
  addNodeView() {
    return ReactNodeViewRenderer(WorkingCopyView);
  },
});

type JSONNode = { type?: string; attrs?: Record<string, unknown>; content?: JSONNode[]; text?: string };

export function textOf(n: JSONNode): string {
  if (n.text) return n.text;
  if (!n.content) return "";
  const sep = n.type === "workingCopy" || n.type === "doc" ? "\n" : "";
  return n.content.map(textOf).join(sep);
}

/** يجمع كل الكتل المرتبطة بالأصل ليتحقق منها الخادم عند الحفظ. */
export function collectRefs(doc: JSONNode) {
  const refs: { block_id: string; node_ids: string[]; mode: "reference" | "working_copy"; text: string }[] = [];
  const walk = (n: JSONNode) => {
    if (n.type === "originRef") {
      refs.push({ block_id: String(n.attrs!.blockId), node_ids: n.attrs!.nodeIds as string[], mode: "reference", text: String(n.attrs!.text) });
    } else if (n.type === "workingCopy") {
      refs.push({ block_id: String(n.attrs!.blockId), node_ids: n.attrs!.nodeIds as string[], mode: "working_copy", text: textOf(n) });
    }
    n.content?.forEach(walk);
  };
  walk(doc);
  return refs;
}

export function plainText(doc: JSONNode): string {
  const out: string[] = [];
  const walk = (n: JSONNode) => {
    if (n.type === "originRef") out.push(String(n.attrs!.text));
    else if (["paragraph", "heading", "listItem"].includes(n.type ?? "")) out.push(textOf(n));
    else n.content?.forEach(walk);
  };
  walk(doc);
  return out.join("\n");
}
