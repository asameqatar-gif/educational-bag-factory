import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import NewBagForm from "./form";

export default async function NewBagPage() {
  await requireRole("owner", "admin");
  const supabase = await createClient();
  const [{ data: categories }, { data: ages }] = await Promise.all([
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("age_groups").select("id, name").order("sort_order"),
  ]);
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">حقيبة جديدة</h1>
      <NewBagForm categories={categories ?? []} ages={ages ?? []} />
    </div>
  );
}
