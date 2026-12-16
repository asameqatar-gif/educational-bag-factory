import Link from "next/link";
import { diffWords } from "diff";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function CompareVersions({ params, searchParams }: PageProps<"/projects/[id]/docs/[docId]/versions">) {
  const { id, docId } = await params;
  const sp = await searchParams;
  await requireSession();
  const a = Number(sp.a), b = Number(sp.b);
  const supabase = await createClient();
  const { data: rows } = await supabase.from("document_versions").select("version, plain_text, note, created_at")
    .eq("document_id", docId).in("version", [a, b]);
  const va = rows?.find((r) => r.version === a), vb = rows?.find((r) => r.version === b);
  const parts = va && vb ? diffWords(va.plain_text, vb.plain_text) : [];
  const added = parts.filter((p) => p.added).reduce((n, p) => n + p.value.trim().split(/\s+/).filter(Boolean).length, 0);
  const removed = parts.filter((p) => p.removed).reduce((n, p) => n + p.value.trim().split(/\s+/).filter(Boolean).length, 0);

  return (
    <div className="space-y-4">
      <Link href={`/projects/${id}/docs/${docId}`} className="text-sm text-brand underline">← العودة للمستند</Link>
      <h1 className="text-2xl font-bold">مقارنة الإصدار {a} بالإصدار {b}</h1>
      <p className="text-sm text-stone-600">
        <span className="rounded bg-emerald-100 px-1 text-emerald-800">+{added.toLocaleString("ar")} كلمة</span>{" "}
        <span className="rounded bg-red-100 px-1 text-red-800">−{removed.toLocaleString("ar")} كلمة</span>
      </p>
      {!va || !vb ? <p className="text-stone-500">لم يُعثر على الإصدارين.</p> : (
        <div className="card whitespace-pre-wrap leading-9">
          {parts.map((p, i) => (
            <span key={i} className={p.added ? "bg-emerald-100 text-emerald-900" : p.removed ? "bg-red-100 text-red-900 line-through" : ""}>{p.value}</span>
          ))}
        </div>
      )}
    </div>
  );
}
