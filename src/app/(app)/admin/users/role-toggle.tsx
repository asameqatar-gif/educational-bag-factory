"use client";
import { useTransition } from "react";
import { setRole } from "../../projects/actions";

export default function RoleToggle({ userId, role, on, label }: { userId: string; role: string; on: boolean; label: string }) {
  const [pending, start] = useTransition();
  return <input type="checkbox" aria-label={label} checked={on} disabled={pending} onChange={(e) => start(() => setRole(userId, role, e.target.checked))} />;
}
