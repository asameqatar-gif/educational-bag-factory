"use client";
import { useActionState, useState } from "react";
import { signIn, signUp } from "./actions";

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState(mode === "in" ? signIn : signUp, undefined);
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="card w-full max-w-md">
        <h1 className="mb-1 text-2xl font-bold text-brand">مصنع الحقائب التربوية</h1>
        <p className="mb-6 text-stone-600">{mode === "in" ? "تسجيل الدخول" : "إنشاء حساب جديد"}</p>
        <form action={action} className="space-y-4">
          {mode === "up" && (
            <div>
              <label className="label" htmlFor="name">الاسم</label>
              <input className="input" id="name" name="name" required />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">البريد الإلكتروني</label>
            <input className="input" id="email" name="email" type="email" dir="ltr" required />
          </div>
          <div>
            <label className="label" htmlFor="password">كلمة المرور</label>
            <input className="input" id="password" name="password" type="password" dir="ltr" required />
          </div>
          {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
          {state?.info && <p className="text-sm text-brand">{state.info}</p>}
          <button className="btn w-full" disabled={pending}>
            {pending ? "جارٍ..." : mode === "in" ? "دخول" : "إنشاء الحساب"}
          </button>
        </form>
        <button className="mt-4 text-sm text-brand underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "ليس لديك حساب؟ أنشئي حساباً" : "لديك حساب؟ سجّلي الدخول"}
        </button>
      </div>
    </main>
  );
}
