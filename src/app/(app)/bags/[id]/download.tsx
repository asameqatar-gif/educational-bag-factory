"use client";
import { getDownloadUrl } from "../actions";

export default function DownloadButton({ path }: { path: string }) {
  return (
    <button className="text-brand underline" onClick={async () => window.open(await getDownloadUrl(path), "_blank")}>
      فتح
    </button>
  );
}
