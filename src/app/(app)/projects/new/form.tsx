"use client";
import { useActionState } from "react";
import { createProject } from "../actions";

type Opt = { id: string; title?: string; name?: string };

export default function NewProjectForm({ bags, ages }: { bags: Opt[]; ages: Opt[] }) {
  const [state, action, pending] = useActionState(createProject, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">عنوان المشروع</label>
        <input className="input" id="title" name="title" required placeholder="مثال: بطاقات نشاط مفاتيح الوفاء" />
      </div>
      <div>
        <label className="label" htmlFor="description">الوصف</label>
        <textarea className="input min-h-20" id="description" name="description" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="source_bag_id">الحقيبة المصدر</label>
          <select className="input" id="source_bag_id" name="source_bag_id">
            <option value="">بدون</option>
            {bags.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="age_group_id">الفئة العمرية المستهدفة</label>
          <select className="input" id="age_group_id" name="age_group_id">
            <option value="">بدون</option>
            {ages.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      </div>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "جارٍ الإنشاء..." : "إنشاء المشروع"}</button>
    </form>
  );
}
