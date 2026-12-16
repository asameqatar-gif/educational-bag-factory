import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "producer" | "viewer";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  if (!userId) return null;
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  return {
    userId,
    email: (data!.claims.email as string) ?? "",
    displayName: profile?.display_name ?? "",
    roles: (roles ?? []).map((r) => r.role as Role),
  };
});

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireRole(...allowed: Role[]) {
  const s = await requireSession();
  if (!s.roles.some((r) => allowed.includes(r))) redirect("/dashboard?denied=1");
  return s;
}

export const roleLabel: Record<Role, string> = {
  owner: "المالكة",
  admin: "مشرف",
  producer: "منتج محتوى",
  viewer: "مشاهد",
};
