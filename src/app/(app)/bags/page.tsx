import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const accessLabel: Record<string, string> = { public: "عامة", limited: "محدودة", private: "خاصة" };
const statusLabel: Record<string, string> = { draft: "مسودة", processing: "قيد المعالجة", ready: "جاهزة", archived: "مؤرشفة" };

export default async function BagsPage({ searchParams }: PageProps<"/bags">) {
  await requireSession();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  const supabase = await createClient();
  let bagsQuery = supabase.from("bags").select("id, title, description, access, status, tags, updated_at, categories(name)")
    .order("updated_at", { ascending: false }).limit(100);
  let nodeHits: { id: string; text: string; page_no: number | null; bag_files: { bag_id: string; file_name: string } | null }[] = [];
  if (term) {
    const { data: norm } = await supabase.rpc("ar_normalize", { t: term });
    bagsQuery = bagsQuery.textSearch("search", String(norm ?? term), { type: "plain", config: "simple" });
    const { data } = await supabase.from("content_nodes").select("id, text, page_no, bag_files(bag_id, file_name)")
      .neq("extraction_method", "ocr").neq("node_type", "page")
      .textSearch("search", String(norm ?? term), { type: "plain", config: "simple" }).limit(20);
    nodeHits = (data ?? []) as unknown as typeof nodeHits;
  }
  const { data: bags } = await bagsQuery;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">المكتبة المركزية</h1>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={term} className="input" placeholder="ابحثي في العناوين والوسوم ونصوص الملفات..." />
        <button className="btn">بحث</button>
      </form>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {bags?.map((b) => (
          <Link key={b.id} href={`/bags/${b.id}`} className="card block hover:border-brand">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-bold">{b.title}</h2>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{statusLabel[b.status]} · {accessLabel[b.access]}</span>
            </div>
            <p className="line-clamp-2 text-sm text-stone-600">{b.description || "بدون وصف"}</p>
            <div className="mt-3 flex flex-wrap gap-1">
              {b.tags?.map((t: string) => <span key={t} className="rounded bg-teal-50 px-2 py-0.5 text-xs text-brand">{t}</span>)}
            </div>
          </Link>
        ))}
        {!bags?.length && <p className="text-stone-500">لا توجد حقائب{term ? " مطابقة" : " بعد"}.</p>}
      </div>
      {term && nodeHits.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-bold">نتائج داخل نصوص الملفات</h2>
          <ul className="space-y-3 text-sm">
            {nodeHits.map((n) => (
              <li key={n.id}>
                <Link className="text-brand underline" href={`/bags/${n.bag_files?.bag_id}`}>{n.bag_files?.file_name}</Link>
                {n.page_no && <span className="text-stone-500"> · صفحة {n.page_no.toLocaleString("ar")}</span>}
                <p className="line-clamp-2 text-stone-600">{n.text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
