"use client";
import { useActionState } from "react";
import { createBag } from "../actions";

type Opt = { id: string; name: string };

export default function NewBagForm({ categories, ages }: { categories: Opt[]; ages: Opt[] }) {
  const [state, action, pending] = useActionState(createBag, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">عنوان الحقيبة</label>
        <input className="input" id="title" name="title" required placeholder="مثال: حقيبة القيم" />
      </div>
      <div>
        <label className="label" htmlFor="description">الوصف</label>
        <textarea className="input min-h-24" id="description" name="description" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="category_id">التصنيف</label>
          <select className="input" id="category_id" name="category_id">
            <option value="">بدون</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="access">الإتاحة</label>
          <select className="input" id="access" name="access" defaultValue="private">
            <option value="private">خاصة (المالكة والمشرفون فقط)</option>
            <option value="limited">محدودة (لمن تمنحينهم الصلاحية)</option>
            <option value="public">عامة (لكل المستخدمين المسجلين)</option>
          </select>
        </div>
      </div>
      <fieldset>
        <legend className="label">الفئات العمرية</legend>
        <div className="flex flex-wrap gap-3">
          {ages.map((a) => (
            <label key={a.id} className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="age_group" value={a.id} /> {a.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="tags">الوسوم (افصلي بفاصلة)</label>
        <input className="input" id="tags" name="tags" placeholder="الصدق، الوفاء" />
      </div>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "جارٍ الحفظ..." : "إنشاء الحقيبة"}</button>
    </form>
  );
}
