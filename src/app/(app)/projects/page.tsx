import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const statusLabel: Record<string, string> = {
  draft: "مسودة", in_review: "قيد المراجعة", needs_changes: "يحتاج إلى تعديل",
  approved: "معتمد", rejected: "مرفوض", published: "منشور",
};

export default async function ProjectsPage() {
  const s = await requireSession();
  const supabase = await createClient();
  const canCreate = s.roles.some((r) => ["owner", "admin", "producer"].includes(r));
  const { data: projects } = await supabase.from("projects")
    .select("id, title, description, status, updated_at, owner_id, bags(title)").order("updated_at", { ascending: false });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">المشاريع</h1>
        {canCreate && <Link href="/projects/new" className="btn">مشروع جديد</Link>}
      </div>
      {!canCreate && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">إنشاء المشاريع لمنتجي المحتوى. اطلبي من المالكة منحك هذا الدور.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects?.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className="card block hover:border-brand">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="font-bold">{p.title}</h2>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{statusLabel[p.status]}</span>
            </div>
            {(p.bags as unknown as { title: string } | null)?.title &&
              <p className="text-xs text-stone-500">مشتق من: {(p.bags as unknown as { title: string }).title}</p>}
            <p className="mt-2 line-clamp-2 text-sm text-stone-600">{p.description}</p>
            {p.owner_id !== s.userId && <p className="mt-2 text-xs text-accent">مشروع لمستخدم آخر</p>}
          </Link>
        ))}
        {!projects?.length && <p className="text-stone-500">لا توجد مشاريع بعد.</p>}
      </div>
    </div>
  );
}
