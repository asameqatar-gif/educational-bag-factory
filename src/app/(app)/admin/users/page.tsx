import { requireRole, roleLabel, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import RoleToggle from "./role-toggle";

export default async function UsersPage() {
  await requireRole("owner");
  const supabase = await createClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("id, display_name, created_at").order("created_at"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  const has = (u: string, r: Role) => roles?.some((x) => x.user_id === u && x.role === r) ?? false;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">المستخدمون والأدوار</h1>
      <p className="text-sm text-stone-600">منتج المحتوى يستطيع إنشاء مشاريع مشتقة. المشرف يساعد في إدارة المكتبة. رفع الأصول يبقى للمالكة وحدها.</p>
      <table className="card w-full text-sm">
        <thead><tr className="text-right text-stone-500"><th className="p-2">الاسم</th><th>المالكة</th><th>مشرف</th><th>منتج محتوى</th></tr></thead>
        <tbody className="divide-y divide-stone-100">
          {profiles?.map((p) => (
            <tr key={p.id}>
              <td className="p-2">{p.display_name}</td>
              <td>{has(p.id, "owner") ? "✓" : ""}</td>
              {(["admin", "producer"] as Role[]).map((r) => (
                <td key={r}>{has(p.id, "owner") ? "" : <RoleToggle userId={p.id} role={r} on={has(p.id, r)} label={roleLabel[r]} />}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
