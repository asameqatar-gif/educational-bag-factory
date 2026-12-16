import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import NodeRow from "./node-row";

const typeLabel: Record<string, string> = {
  heading: "عنوان", paragraph: "فقرة", verse: "آية", hadith: "حديث", quote: "اقتباس",
  reference: "مرجع", activity: "نشاط", other: "قراءة OCR", image: "صورة", table: "جدول", section: "قسم",
};

type Node = {
  id: string; parent_id: string | null; node_type: string; ord: number; page_no: number | null; text: string;
  extraction_method: string; confidence: number | null; reviewed: boolean; is_protected: boolean;
};

export default async function FileReviewPage({ params, searchParams }: PageProps<"/bags/[id]/files/[fileId]">) {
  const { id, fileId } = await params;
  const { filter } = await searchParams;
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const [{ data: file }, { data: nodes }, { data: stats }, { data: job }] = await Promise.all([
    supabase.from("bag_files").select("id, file_name, folder_path").eq("id", fileId).eq("bag_id", id).maybeSingle(),
    supabase.from("content_nodes")
      .select("id, parent_id, node_type, ord, page_no, text, extraction_method, confidence, reviewed, is_protected")
      .eq("bag_file_id", fileId).order("ord").limit(5000),
    supabase.from("file_review_stats").select("*").eq("bag_file_id", fileId).maybeSingle(),
    supabase.from("file_jobs").select("status, error, finished_at").eq("bag_file_id", fileId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!file) notFound();
  const path = `/bags/${id}/files/${fileId}`;
  const all = (nodes ?? []) as Node[];
  const pages = all.filter((n) => n.node_type === "page");
  const onlyAttention = filter === "attention";
  const childrenOf = (pid: string) => all.filter((n) => n.parent_id === pid)
    .filter((n) => !onlyAttention || n.extraction_method === "ocr" || (!n.reviewed && (n.is_protected || (n.confidence ?? 1) < 0.5)));

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/bags/${id}`} className="text-sm text-brand underline">← العودة للحقيبة</Link>
        <h1 className="mt-2 text-2xl font-bold">مراجعة النص المستخرج: {file.file_name}</h1>
        <p className="mt-1 text-sm text-stone-600">
          هذا نص مقروء من الأصل للبحث والاستخدام لاحقاً. الأصل نفسه لا يتغير. التصحيح هنا لمطابقة الأصل فقط، ويُسجَّل كل تصحيح.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["حالة الاستخراج", job ? ({ queued: "بالانتظار", running: "جارٍ", done: "مكتمل", failed: "فشل" } as Record<string, string>)[job.status] : "لم يبدأ"],
          ["الأسطر", stats?.lines ?? 0],
          ["تمت مراجعتها", stats?.reviewed ?? 0],
          ["نصوص محمية لم تُراجع", stats?.protected_unreviewed ?? 0],
          ["أسطر منخفضة الثقة", stats?.low_confidence ?? 0],
        ].map(([k, v]) => (
          <div key={String(k)} className="card !p-3">
            <div className="text-xl font-bold text-brand">{typeof v === "number" ? v.toLocaleString("ar") : v}</div>
            <div className="text-xs text-stone-600">{k}</div>
          </div>
        ))}
      </div>
      {job?.status === "failed" && <p className="rounded bg-red-50 p-3 text-sm text-red-800">خطأ: {job.error}</p>}

      <div className="flex gap-2 text-sm">
        <Link href={path} className={onlyAttention ? "btn-ghost" : "btn"}>كل الأسطر</Link>
        <Link href={`${path}?filter=attention`} className={onlyAttention ? "btn" : "btn-ghost"}>ما يحتاج انتباهك فقط</Link>
      </div>

      {pages.map((p) => {
        const kids = childrenOf(p.id);
        if (onlyAttention && kids.length === 0) return null;
        return (
          <section key={p.id} className="card">
            <h2 className="mb-3 font-bold">صفحة {p.page_no?.toLocaleString("ar")}</h2>
            <ul className="space-y-1">
              {kids.map((n) => (
                <NodeRow key={n.id} node={n} label={typeLabel[n.node_type] ?? n.node_type} path={path} />
              ))}
            </ul>
          </section>
        );
      })}
      {!pages.length && <p className="text-stone-500">لم يُستخرج نص بعد. يعمل عامل الاستخراج في الخلفية.</p>}
    </div>
  );
}
