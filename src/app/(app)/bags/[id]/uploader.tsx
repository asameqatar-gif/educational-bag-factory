"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { finalizeUpload, requestUpload } from "../actions";
import { formatBytes } from "@/lib/files";

type Item = { name: string; folder: string; size: number; status: string; error?: boolean };

async function sha256Hex(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function Uploader({ bagId }: { bagId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const set = (i: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const files = [...list].filter((f) => !f.name.startsWith("."));
    const folderOf = (f: File) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || "";
      return rel.split("/").slice(0, -1).join("/");
    };
    setItems(files.map((f) => ({ name: f.name, folder: folderOf(f), size: f.size, status: "بانتظار الدور" })));
    setBusy(true);
    const supabase = createClient();
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        set(i, { status: "حساب البصمة..." });
        const sha = await sha256Hex(f);
        const req = await requestUpload(bagId, f.name, sha);
        if (req.duplicate) { set(i, { status: "موجود مسبقاً (نفس البصمة)، تم تخطيه" }); continue; }
        set(i, { status: "جارٍ الرفع..." });
        const { error } = await supabase.storage.from("originals")
          .uploadToSignedUrl(req.path, req.token, f, { contentType: f.type || "application/octet-stream" });
        if (error) throw new Error(error.message);
        set(i, { status: "التحقق من سلامة الملف..." });
        await finalizeUpload({ bagId, path: req.path, fileName: f.name, folderPath: folderOf(f), mime: f.type, sha256: sha });
        set(i, { status: "✓ حُفظ كأصل محمي" });
      } catch (e) {
        set(i, { status: "تعذّر: " + (e as Error).message, error: true });
      }
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <section className="card">
      <h2 className="mb-1 text-lg font-bold">رفع ملفات أصلية</h2>
      <p className="mb-4 text-sm text-stone-500">
        PDF وWord وPowerPoint وExcel والصور والصوت والفيديو. رفع مجلد كامل يحفظ بنيته (المراحل والأسابيع).
      </p>
      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={busy} onClick={() => filesRef.current?.click()}>اختيار ملفات</button>
        <button className="btn-ghost" disabled={busy} onClick={() => folderRef.current?.click()}>رفع مجلد كامل</button>
        <input ref={filesRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
        <input ref={folderRef} type="file" multiple hidden
          {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          onChange={(e) => upload(e.target.files)} />
      </div>
      {items.length > 0 && (
        <ul className="mt-4 max-h-80 space-y-1 overflow-auto text-sm">
          {items.map((it, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span className="truncate">{it.folder ? `${it.folder}/` : ""}{it.name} <span className="text-stone-400">({formatBytes(it.size)})</span></span>
              <span className={it.error ? "text-red-700" : "text-stone-600"}>{it.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
