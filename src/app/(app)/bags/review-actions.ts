"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function confirmNode(nodeId: string, path: string) {
  await requireRole("owner");
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_node", { p_node: nodeId });
  if (error) throw new Error(error.message);
  revalidatePath(path);
}

export async function correctNode(nodeId: string, text: string, reason: string, path: string) {
  await requireRole("owner");
  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_node_text", { p_node: nodeId, p_text: text, p_reason: reason || "مطابقة الأصل" });
  if (error) throw new Error(error.message);
  revalidatePath(path);
}

export async function requeueExtraction(fileId: string, path: string) {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("requeue_extraction", { p_file: fileId });
  if (error) throw new Error(error.message);
  revalidatePath(path);
}

export async function requestAnalysis(bagId: string) {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_analysis", { p_bag: bagId });
  if (error) return { error: error.message };
  revalidatePath(`/bags/${bagId}`);
  return {};
}

export async function decideSuggestion(id: string, accept: boolean, bagId: string) {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_suggestion", { p_id: id, p_accept: accept });
  if (error) throw new Error(error.message);
  revalidatePath(`/bags/${bagId}`);
}
