"use server";
import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { detectKind } from "@/lib/files";

export type FormState = { error?: string } | undefined;

export async function createBag(_: FormState, form: FormData): Promise<FormState> {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { error: "عنوان الحقيبة مطلوب." };
  const tags = String(form.get("tags") ?? "").split(/[،,]/).map((t) => t.trim()).filter(Boolean);
  const { data, error } = await supabase.from("bags").insert({
    title,
    description: String(form.get("description") ?? "").trim(),
    category_id: (form.get("category_id") as string) || null,
    access: (form.get("access") as string) || "private",
    tags,
  }).select("id").single();
  if (error) return { error: "تعذّر إنشاء الحقيبة: " + error.message };
  const ages = form.getAll("age_group").map(String);
  if (ages.length) await supabase.from("bag_age_groups").insert(ages.map((a) => ({ bag_id: data.id, age_group_id: a })));
  await supabase.rpc("log_action", { p_action: "create_bag", p_type: "bag", p_id: data.id, p_details: { title } });
  redirect(`/bags/${data.id}`);
}

export async function updateBagMeta(bagId: string, patch: { access?: string; status?: string }) {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const { error } = await supabase.from("bags").update(patch).eq("id", bagId);
  if (error) throw new Error(error.message);
  await supabase.rpc("log_action", { p_action: "update_bag", p_type: "bag", p_id: bagId, p_details: patch });
  revalidatePath(`/bags/${bagId}`);
}

// الخطوة 1: إذن رفع مباشر إلى حاوية الأصول (الملف لا يمر عبر خادم التطبيق)
export async function requestUpload(bagId: string, fileName: string, sha256: string) {
  await requireRole("owner");
  const supabase = await createClient();
  const { data: dup } = await supabase.from("bag_files").select("id").eq("bag_id", bagId).eq("sha256", sha256).maybeSingle();
  if (dup) return { duplicate: true as const };
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") : "bin";
  const path = `${bagId}/${randomUUID()}.${ext}`;
  const { data, error } = await supabase.storage.from("originals").createSignedUploadUrl(path);
  if (error) throw new Error(error.message);
  return { duplicate: false as const, path: data.path, token: data.token };
}

// الخطوة 2: الخادم يعيد حساب البصمة من الملف المخزَّن نفسه ثم يسجّله كأصل غير قابل للتعديل
export async function finalizeUpload(input: {
  bagId: string; path: string; fileName: string; folderPath: string; mime: string; sha256: string;
}) {
  await requireRole("owner");
  const supabase = await createClient();
  const { data: blob, error } = await supabase.storage.from("originals").download(input.path);
  if (error || !blob) throw new Error("لم يُعثر على الملف بعد الرفع.");
  const buf = Buffer.from(await blob.arrayBuffer());
  const serverSha = createHash("sha256").update(buf).digest("hex");
  if (serverSha !== input.sha256) throw new Error("بصمة الملف لا تطابق ما رُفع. أعيدي المحاولة.");
  const { error: insErr } = await supabase.from("bag_files").insert({
    bag_id: input.bagId,
    folder_path: input.folderPath,
    file_name: input.fileName,
    kind: detectKind(input.fileName, input.mime),
    mime_type: input.mime || "application/octet-stream",
    size_bytes: buf.length,
    sha256: serverSha,
    storage_path: input.path,
  });
  if (insErr) throw new Error(insErr.message);
  revalidatePath(`/bags/${input.bagId}`);
  return { ok: true };
}

export async function getDownloadUrl(path: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("originals").createSignedUrl(path, 300);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
