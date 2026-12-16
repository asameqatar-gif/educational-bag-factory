import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import DocEditor from "@/components/editor/doc-editor";
import DocSuggestions from "./suggestions";

export default async function DocPage({ params }: PageProps<"/projects/[id]/docs/[docId]">) {
  const { id, docId } = await params;
  await requireSession();
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("id, title, current_version, project_id, projects(title, source_bag_id)")
    .eq("id", docId).eq("project_id", id).maybeSingle();
  if (!doc) notFound();
  const [{ data: ver }, { data: versions }, { data: canEdit }, { data: bags }, { data: sugg }] = await Promise.all([
    supabase.from("document_versions").select("content").eq("document_id", docId).eq("version", doc.current_version).maybeSingle(),
    supabase.from("document_versions").select("version, note, created_at").eq("document_id", docId).order("version", { ascending: false }).limit(30),
    supabase.rpc("can_edit_project", { p: id }),
    supabase.from("bags").select("id, title").order("title"),
    supabase.from("document_suggestions").select("id, proposed_text, rationale, source, status, base_version, created_at")
      .eq("document_id", docId).eq("status", "pending").order("created_at"),
  ]);
  const project = doc.projects as unknown as { title: string; source_bag_id: string | null };
  const path = `/projects/${id}/docs/${docId}`;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
      <div className="space-y-3">
        <Link href={`/projects/${id}`} className="text-sm text-brand underline">← {project.title}</Link>
        <h1 className="text-2xl font-bold">{doc.title}</h1>
        <DocEditor key={doc.current_version} docId={docId} version={doc.current_version}
          content={ver?.content ?? { type: "doc", content: [{ type: "paragraph" }] }}
          canEdit={!!canEdit} bags={bags ?? []} defaultBagId={project.source_bag_id} />
      </div>
      <aside className="space-y-4">
        <section className="card">
          <h2 className="mb-2 font-bold">الإصدارات</h2>
          <ul className="space-y-1 text-sm">
            {versions?.map((v, i) => (
              <li key={v.version} className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium">إصدار {v.version.toLocaleString("ar")}</span>
                  {v.note && <span className="text-stone-500"> · {v.note}</span>}
                </span>
                {i < (versions.length - 1) && (
                  <Link className="shrink-0 text-xs text-brand underline" href={`${path}/versions?a=${versions[i + 1].version}&b=${v.version}`}>مقارنة بالسابق</Link>
                )}
              </li>
            ))}
          </ul>
        </section>
        <DocSuggestions docId={docId} baseVersion={doc.current_version} items={sugg ?? []} canEdit={!!canEdit} path={path} />
      </aside>
    </div>
  );
}
