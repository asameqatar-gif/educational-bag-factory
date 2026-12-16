"use client";
import { useTransition } from "react";
import { createDocument } from "../actions";

export default function NewDocButton({ projectId, unitId, label = "مستند جديد" }: { projectId: string; unitId?: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="text-sm text-brand underline" disabled={pending}
      onClick={() => {
        const title = window.prompt("عنوان المستند");
        if (title?.trim()) start(() => createDocument(projectId, title.trim(), unitId));
      }}>
      {pending ? "..." : label}
    </button>
  );
}
