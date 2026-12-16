import { Suspense } from "react";
import Link from "next/link";
import { requireSession, roleLabel } from "@/lib/auth";
import { signOut } from "@/app/login/actions";

async function UserNav() {
  const s = await requireSession();
  const isAdmin = s.roles.some((r) => r === "owner" || r === "admin");
  return (
    <>
      {isAdmin && <Link className="rounded-lg px-3 py-2 hover:bg-stone-100" href="/bags/new">حقيبة جديدة</Link>}
      {s.roles.includes("owner") && <Link className="rounded-lg px-3 py-2 hover:bg-stone-100" href="/admin/users">المستخدمون والأدوار</Link>}
      <div className="mt-8 border-t border-stone-200 pt-4 text-sm">
        <div className="font-medium">{s.displayName || s.email}</div>
        <div className="text-stone-500">{s.roles.map((r) => roleLabel[r]).join("، ")}</div>
        <form action={signOut}><button className="mt-3 text-brand underline">تسجيل الخروج</button></form>
      </div>
    </>
  );
}

const Loading = () => <div className="animate-pulse text-stone-400">جارٍ التحميل...</div>;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1">
      <aside className="w-60 shrink-0 border-l border-stone-200 bg-white p-4">
        <div className="mb-6 text-lg font-bold text-brand">مصنع الحقائب</div>
        <nav className="flex flex-col gap-1 text-stone-700">
          <Link className="rounded-lg px-3 py-2 hover:bg-stone-100" href="/dashboard">لوحة التحكم</Link>
          <Link className="rounded-lg px-3 py-2 hover:bg-stone-100" href="/bags">المكتبة المركزية</Link>
          <Link className="rounded-lg px-3 py-2 hover:bg-stone-100" href="/projects">المشاريع</Link>
          <Suspense fallback={null}><UserNav /></Suspense>
        </nav>
      </aside>
      <main className="flex-1 p-8">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}
