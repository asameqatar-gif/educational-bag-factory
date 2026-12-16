import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const s = await requireSession();
  const { denied } = await searchParams;
  const supabase = await createClient();
  const isAdmin = s.roles.some((r) => r === "owner" || r === "admin");
  const count = async (t: string, f?: [string, string]) => {
    let q = supabase.from(t).select("*", { count: "exact", head: true });
    if (f) q = q.eq(f[0], f[1]);
    return (await q).count ?? 0;
  };
  const [bags, files, pendingJobs, pendingSuggestions] = await Promise.all([
    count("bags"), count("bag_files"),
    isAdmin ? count("file_jobs", ["status", "queued"]) : 0,
    isAdmin ? count("ai_suggestions", ["status", "pending"]) : 0,
  ]);
  const { data: recent } = isAdmin
    ? await supabase.from("audit_log").select("id, action, entity_type, details, at").order("at", { ascending: false }).limit(8)
    : { data: [] };

  const stats = [
    { label: "الحقائب", value: bags },
    { label: "الملفات الأصلية", value: files },
    ...(isAdmin ? [{ label: "ملفات بانتظار المعالجة", value: pendingJobs }, { label: "اقتراحات بانتظار قرارك", value: pendingSuggestions }] : []),
  ];
  const actionLabel: Record<string, string> = {
    upload_original: "رفع ملف أصلي", correct_extraction: "تصحيح نص مستخرج",
    accept_suggestion: "قبول اقتراح", reject_suggestion: "رفض اقتراح", create_bag: "إنشاء حقيبة",
  };

  return (
    <div className="space-y-8">
      {denied && <p className="rounded-lg bg-amber-50 p-3 text-amber-800">ليست لديك صلاحية لفتح تلك الصفحة.</p>}
      <h1 className="text-2xl font-bold">أهلاً {s.displayName}</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((x) => (
          <div key={x.label} className="card">
            <div className="text-3xl font-bold text-brand">{x.value.toLocaleString("ar")}</div>
            <div className="mt-1 text-stone-600">{x.label}</div>
          </div>
        ))}
      </div>
      {isAdmin && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">آخر العمليات (سجل التدقيق)</h2>
            <Link href="/bags/new" className="btn">حقيبة جديدة</Link>
          </div>
          {recent?.length ? (
            <ul className="divide-y divide-stone-100">
              {recent.map((r) => (
                <li key={r.id} className="flex justify-between py-2 text-sm">
                  <span>{actionLabel[r.action] ?? r.action} {r.details?.file_name ? `: ${r.details.file_name}` : ""}</span>
                  <time className="text-stone-500">{new Date(r.at).toLocaleString("ar-QA")}</time>
                </li>
              ))}
            </ul>
          ) : <p className="text-stone-500">لا توجد عمليات بعد.</p>}
        </section>
      )}
    </div>
  );
}
