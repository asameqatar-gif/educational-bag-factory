import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import UnitTree, { type Unit, type UnitLink } from "./unit-tree";
import NewDocButton from "./new-doc";

const statusLabel: Record<string, string> = {
  draft: "مسودة", in_review: "قيد المراجعة", needs_changes: "يحتاج إلى تعديل",
  approved: "معتمد", rejected: "مرفوض", published: "منشور",
};

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const s = await requireSession();
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects")
    .select("id, title, description, status, owner_id, bags(id, title), age_groups(name)").eq("id", id).maybeSingle();
  if (!project) notFound();
  const [{ data: units }, { data: links }, { data: docs }, { data: canEdit }] = await Promise.all([
    supabase.from("project_units").select("id, parent_id, kind, title, ord, document_id").eq("project_id", id).order("ord"),
    supabase.from("unit_links").select("from_unit, to_unit, relation"),
    supabase.from("documents").select("id, title, current_version, updated_at").eq("project_id", id).order("created_at"),
    supabase.rpc("can_edit_project", { p: id }),
  ]);
  const bag = project.bags as unknown as { id: string; title: string } | null;
  const age = project.age_groups as unknown as { name: string } | null;
  const unitIds = new Set((units ?? []).map((u) => u.id));

  return (
    <div className="space-y-6">
      <header>
        <Link href="/projects" className="text-sm text-brand underline">← المشاريع</Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-2xl font-bold">{project.title}</h1>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{statusLabel[project.status]}</span>
        </div>
        <p className="mt-1 text-sm text-stone-600">
          {bag && <>مشتق من <Link className="text-brand underline" href={`/bags/${bag.id}`}>{bag.title}</Link></>}
          {age && <> · {age.name}</>}
          {project.owner_id !== s.userId && <> · مشروع لمستخدم آخر (عرض فقط)</>}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-1 text-lg font-bold">الوحدات والأهداف</h2>
          <p className="mb-4 text-sm text-stone-500">ابني هيكل المنتج: وحدات، دروس، أهداف، أنشطة، مخرجات، وتقويم. واربطي كل هدف بما يحققه.</p>
          <UnitTree projectId={id} units={(units ?? []) as Unit[]}
            links={((links ?? []) as UnitLink[]).filter((l) => unitIds.has(l.from_unit))}
            docs={docs ?? []} canEdit={!!canEdit} />
        </section>
        <section className="card h-fit">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">المستندات</h2>
            {canEdit && <NewDocButton projectId={id} />}
          </div>
          <ul className="space-y-2">
            {docs?.map((d) => (
              <li key={d.id}>
                <Link href={`/projects/${id}/docs/${d.id}`} className="block rounded-lg border border-stone-200 p-3 hover:border-brand">
                  <div className="font-medium">{d.title}</div>
                  <div className="text-xs text-stone-500">الإصدار {d.current_version.toLocaleString("ar")} · {new Date(d.updated_at).toLocaleDateString("ar-QA")}</div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
