"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole, requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string } | undefined;

export async function createProject(_: FormState, form: FormData): Promise<FormState> {
  await requireRole("owner", "admin", "producer");
  const supabase = await createClient();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { error: "عنوان المشروع مطلوب." };
  const { data, error } = await supabase.from("projects").insert({
    title,
    description: String(form.get("description") ?? "").trim(),
    source_bag_id: (form.get("source_bag_id") as string) || null,
    age_group_id: (form.get("age_group_id") as string) || null,
  }).select("id").single();
  if (error) return { error: "تعذّر إنشاء المشروع: " + error.message };
  const { data: doc } = await supabase.from("documents").insert({ project_id: data.id, title: "المحتوى الرئيسي" }).select("id").single();
  if (doc) {
    await supabase.rpc("save_document_version", {
      p_doc: doc.id, p_content: { type: "doc", content: [{ type: "paragraph" }] }, p_plain: "", p_note: "إنشاء المستند", p_refs: [], p_base: 0,
    });
  }
  redirect(`/projects/${data.id}`);
}

export async function addUnit(projectId: string, parentId: string | null, kind: string, title: string) {
  await requireSession();
  const supabase = await createClient();
  const { count } = await supabase.from("project_units").select("*", { count: "exact", head: true })
    .eq("project_id", projectId).filter("parent_id", parentId ? "eq" : "is", parentId ?? null);
  const { error } = await supabase.from("project_units").insert({ project_id: projectId, parent_id: parentId, kind, title, ord: count ?? 0 });
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}`);
}

export async function renameUnit(projectId: string, id: string, title: string) {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("project_units").update({ title }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}`);
}

export async function deleteUnit(projectId: string, id: string) {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("project_units").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}`);
}

export async function toggleLink(projectId: string, from: string, to: string, relation: string, on: boolean) {
  await requireSession();
  const supabase = await createClient();
  const { error } = on
    ? await supabase.from("unit_links").insert({ from_unit: from, to_unit: to, relation })
    : await supabase.from("unit_links").delete().match({ from_unit: from, to_unit: to, relation });
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}`);
}

export async function createDocument(projectId: string, title: string, unitId?: string) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").insert({ project_id: projectId, title }).select("id").single();
  if (error) throw new Error(error.message);
  await supabase.rpc("save_document_version", {
    p_doc: data.id, p_content: { type: "doc", content: [{ type: "paragraph" }] }, p_plain: "", p_note: "إنشاء المستند", p_refs: [], p_base: 0,
  });
  if (unitId) await supabase.from("project_units").update({ document_id: data.id }).eq("id", unitId);
  redirect(`/projects/${projectId}/docs/${data.id}`);
}

export type RefPayload = { block_id: string; node_ids: string[]; mode: "reference" | "working_copy"; text: string };

export async function saveVersion(docId: string, content: unknown, plain: string, note: string, refs: RefPayload[], base: number) {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_document_version", {
    p_doc: docId, p_content: content, p_plain: plain, p_note: note, p_refs: refs, p_base: base,
  });
  if (error) return { error: error.message };
  return { version: data as number };
}

// ---------- منتقي المحتوى من الحقائب ----------
export async function listBagFiles(bagId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data } = await supabase.from("bag_files").select("id, folder_path, file_name").eq("bag_id", bagId).order("folder_path").order("file_name");
  return data ?? [];
}

export async function listFileNodes(fileId: string) {
  await requireSession();
  const supabase = await createClient();
  const { data } = await supabase.from("content_nodes")
    .select("id, node_type, page_no, text, is_protected, reviewed, confidence")
    .eq("bag_file_id", fileId).neq("extraction_method", "ocr").neq("node_type", "page").order("ord").limit(5000);
  return data ?? [];
}

export async function suggestEdit(docId: string, baseVersion: number, blockId: string | null, text: string, rationale: string) {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("document_suggestions").insert({
    document_id: docId, base_version: baseVersion, block_id: blockId, proposed_text: text, rationale,
  });
  if (error) return { error: error.message };
  return {};
}

export async function decideDocSuggestion(id: string, accept: boolean, path: string) {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_document_suggestion", { p_id: id, p_accept: accept });
  if (error) throw new Error(error.message);
  revalidatePath(path);
}

export async function setRole(userId: string, role: string, on: boolean) {
  await requireRole("owner");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_role", { p_user: userId, p_role: role, p_on: on });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
}
