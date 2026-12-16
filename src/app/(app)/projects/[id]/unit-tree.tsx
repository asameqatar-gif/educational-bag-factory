"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { addUnit, deleteUnit, renameUnit, toggleLink } from "../actions";
import NewDocButton from "./new-doc";

export type Unit = { id: string; parent_id: string | null; kind: string; title: string; ord: number; document_id: string | null };
export type UnitLink = { from_unit: string; to_unit: string; relation: string };

const kindLabel: Record<string, string> = {
  unit: "وحدة", lesson: "درس", objective: "هدف", activity: "نشاط", output: "مخرج", assessment: "تقويم",
};
const kindColor: Record<string, string> = {
  unit: "bg-teal-100 text-teal-800", lesson: "bg-sky-100 text-sky-800", objective: "bg-amber-100 text-amber-800",
  activity: "bg-violet-100 text-violet-800", output: "bg-emerald-100 text-emerald-800", assessment: "bg-rose-100 text-rose-800",
};
const childKinds: Record<string, string[]> = {
  root: ["unit"], unit: ["lesson", "objective"], lesson: ["objective", "activity", "output", "assessment"],
  objective: [], activity: [], output: [], assessment: [],
};
const relationFor: Record<string, string> = { activity: "achieved_by", output: "evidenced_by", assessment: "assessed_by" };
const relationLabel: Record<string, string> = { achieved_by: "يتحقق عبر", evidenced_by: "يظهر في", assessed_by: "يُقاس بـ" };

export default function UnitTree({ projectId, units, links, docs, canEdit }:
  { projectId: string; units: Unit[]; links: UnitLink[]; docs: { id: string; title: string }[]; canEdit: boolean }) {
  const [pending, start] = useTransition();
  const [linking, setLinking] = useState<string | null>(null);
  const byParent = (pid: string | null) => units.filter((u) => u.parent_id === pid).sort((a, b) => a.ord - b.ord);
  const title = (id: string) => units.find((u) => u.id === id)?.title ?? "";
  const linkable = units.filter((u) => relationFor[u.kind]);

  const add = (parent: string | null, kind: string) => {
    const t = window.prompt(`عنوان ${kindLabel[kind]}`);
    if (t?.trim()) start(() => addUnit(projectId, parent, kind, t.trim()));
  };

  const render = (u: Unit) => {
    const outgoing = links.filter((l) => l.from_unit === u.id);
    const doc = docs.find((d) => d.id === u.document_id);
    return (
      <li key={u.id} className="mt-2">
        <div className="group flex flex-wrap items-center gap-2">
          <span className={`rounded px-1.5 py-0.5 text-xs ${kindColor[u.kind]}`}>{kindLabel[u.kind]}</span>
          <span className="font-medium">{u.title}</span>
          {doc && <Link className="text-xs text-brand underline" href={`/projects/${projectId}/docs/${doc.id}`}>📄 {doc.title}</Link>}
          {canEdit && (
            <span className="flex gap-2 text-xs text-stone-500 opacity-0 transition group-hover:opacity-100">
              {childKinds[u.kind].map((k) => (
                <button key={k} className="underline" disabled={pending} onClick={() => add(u.id, k)}>+ {kindLabel[k]}</button>
              ))}
              {u.kind === "objective" && <button className="underline" onClick={() => setLinking(linking === u.id ? null : u.id)}>ربط</button>}
              {!doc && u.kind !== "objective" && <NewDocButton projectId={projectId} unitId={u.id} label="+ محتوى" />}
              <button className="underline" onClick={() => { const t = window.prompt("العنوان", u.title); if (t?.trim()) start(() => renameUnit(projectId, u.id, t.trim())); }}>تسمية</button>
              <button className="text-red-600 underline" onClick={() => { if (window.confirm(`حذف «${u.title}» وما تحته؟`)) start(() => deleteUnit(projectId, u.id)); }}>حذف</button>
            </span>
          )}
        </div>
        {outgoing.length > 0 && (
          <ul className="mr-8 mt-1 space-y-0.5 text-xs text-stone-600">
            {outgoing.map((l) => <li key={l.to_unit + l.relation}>↳ {relationLabel[l.relation]}: {title(l.to_unit)}</li>)}
          </ul>
        )}
        {linking === u.id && (
          <div className="mr-8 mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <div className="mb-2 font-medium">اربطي الهدف «{u.title}» بـ:</div>
            {linkable.length === 0 && <p className="text-stone-500">أضيفي أنشطة أو مخرجات أو تقويماً أولاً.</p>}
            {linkable.map((t) => {
              const rel = relationFor[t.kind];
              const on = links.some((l) => l.from_unit === u.id && l.to_unit === t.id && l.relation === rel);
              return (
                <label key={t.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={on} disabled={pending}
                    onChange={(e) => start(() => toggleLink(projectId, u.id, t.id, rel, e.target.checked))} />
                  <span className={`rounded px-1 text-xs ${kindColor[t.kind]}`}>{kindLabel[t.kind]}</span> {t.title}
                </label>
              );
            })}
          </div>
        )}
        {byParent(u.id).length > 0 && <ul className="mr-6 border-r border-stone-200 pr-3">{byParent(u.id).map(render)}</ul>}
      </li>
    );
  };

  return (
    <div>
      <ul>{byParent(null).map(render)}</ul>
      {units.length === 0 && <p className="text-sm text-stone-500">لا توجد وحدات بعد.</p>}
      {canEdit && <button className="btn-ghost mt-4 text-sm" disabled={pending} onClick={() => add(null, "unit")}>+ وحدة جديدة</button>}
    </div>
  );
}
