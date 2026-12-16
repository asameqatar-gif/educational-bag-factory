import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import NewProjectForm from "./form";

export default async function NewProjectPage() {
  await requireRole("owner", "admin", "producer");
  const supabase = await createClient();
  const [{ data: bags }, { data: ages }] = await Promise.all([
    supabase.from("bags").select("id, title").order("title"),
    supabase.from("age_groups").select("id, name").order("sort_order"),
  ]);
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">مشروع جديد</h1>
      <p className="text-stone-600">المشروع منتج مشتق من حقيبة أصلية. تسحبين منه الأنشطة والنصوص كإشارات إلى الأصل، فيبقى الأصل كما هو.</p>
      <NewProjectForm bags={bags ?? []} ages={ages ?? []} />
    </div>
  );
}
