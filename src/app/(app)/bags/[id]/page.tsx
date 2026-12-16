import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatBytes, kindLabel, type FileKind } from "@/lib/files";
import Uploader from "./uploader";
import DownloadButton from "./download";
import Link from "next/link";
import Suggestions, { type Suggestion } from "./suggestions";

type FileRow = {
  id: string; folder_path: string; file_name: string; kind: FileKind; size_bytes: number;
  sha256: string; storage_path: string; version: number; uploaded_at: string;
};

export default async function BagPage({ params }: PageProps<"/bags/[id]">) {
  const { id } = await params;
  const s = await requireSession();
  const supabase = await createClient();
  const { data: bag } = await supabase.from("bags")
    .select("id, title, description, access, status, tags, categories(name), bag_age_groups(age_groups(name))")
    .eq("id", id).maybeSingle();
  if (!bag) notFound();
  const { data: files } = await supabase.from("bag_files")
    .select("id, folder_path, file_name, kind, size_bytes, sha256, storage_path, version, uploaded_at")
    .eq("bag_id", id).order("folder_path").order("file_name");
  const isOwner = s.roles.includes("owner");
  const isAdmin = isOwner || s.roles.includes("admin");
  const [{ data: sugg }, { data: run }] = isAdmin ? await Promise.all([
    supabase.from("ai_suggestions").select("id, kind, payload, status").eq("bag_id", id).order("created_at"),
    supabase.from("analysis_runs").select("status, error, cost_usd, created_at").eq("bag_id", id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]) : [{ data: [] }, { data: null }];

  // تجميع الملفات حسب المجلد للحفاظ على بنية الحقيبة الأصلية
  const groups = new Map<string, FileRow[]>();
  for (const f of (files ?? []) as FileRow[]) {
    const k = f.folder_path || "الجذر";
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  const ages = (bag.bag_age_groups as unknown as { age_groups: { name: string } | null }[])
    .map((x) => x.age_groups?.name).filter(Boolean);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">{bag.title}</h1>
        <p className="mt-1 text-stone-600">{bag.description}</p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {ages.map((a) => <span key={a} className="rounded bg-amber-50 px-2 py-0.5 text-accent">{a}</span>)}
          {bag.tags?.map((t: string) => <span key={t} className="rounded bg-teal-50 px-2 py-0.5 text-brand">{t}</span>)}
        </div>
      </header>

      {isOwner && <Uploader bagId={bag.id} />}
      {isAdmin && <Suggestions bagId={bag.id} items={(sugg ?? []) as Suggestion[]} run={run} />}

      <section className="card">
        <h2 className="mb-1 text-lg font-bold">الملفات الأصلية ({files?.length ?? 0})</h2>
        <p className="mb-4 text-sm text-stone-500">الأصل محفوظ كما رُفع ولا يمكن تعديله أو حذفه. كل ملف له بصمة SHA-256 للتحقق من سلامته.</p>
        {[...groups.entries()].map(([folder, list]) => (
          <div key={folder} className="mb-5">
            <h3 className="mb-2 font-medium text-stone-700">📁 {folder}</h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-stone-100">
                {list.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2">{f.file_name}</td>
                    <td className="py-2 text-stone-500">{kindLabel[f.kind]}</td>
                    <td className="py-2 text-stone-500">{formatBytes(f.size_bytes)}</td>
                    <td className="py-2 font-mono text-xs text-stone-400" dir="ltr" title={f.sha256}>{f.sha256.slice(0, 12)}…</td>
                    <td className="py-2 text-left">
                      <span className="flex justify-end gap-3">
                        {isOwner && <Link className="text-brand underline" href={`/bags/${bag.id}/files/${f.id}`}>مراجعة النص</Link>}
                        <DownloadButton path={f.storage_path} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {!files?.length && <p className="text-stone-500">لم تُرفع ملفات بعد.</p>}
      </section>
    </div>
  );
}
