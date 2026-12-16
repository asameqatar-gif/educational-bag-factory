export type FileKind = "pdf" | "docx" | "pptx" | "xlsx" | "image" | "audio" | "video" | "text" | "other";

export function detectKind(name: string, mime: string): FileKind {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "pdf";
  if (["doc", "docx", "odt", "rtf"].includes(ext)) return "docx";
  if (["ppt", "pptx", "odp", "key"].includes(ext)) return "pptx";
  if (["xls", "xlsx", "ods", "csv"].includes(ext)) return "xlsx";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("text/") || ["txt", "md"].includes(ext)) return "text";
  return "other";
}

export const kindLabel: Record<FileKind, string> = {
  pdf: "PDF", docx: "مستند", pptx: "عرض تقديمي", xlsx: "جدول", image: "صورة",
  audio: "صوت", video: "فيديو", text: "نص", other: "ملف",
};

export function formatBytes(n: number) {
  if (n < 1024) return `${n} بايت`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} ك.ب`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} م.ب`;
  return `${(n / 1024 ** 3).toFixed(2)} ج.ب`;
}
