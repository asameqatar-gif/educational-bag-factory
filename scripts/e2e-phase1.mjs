// اختبار شامل للمرحلة 1 على Supabase محلي حقيقي (Auth + DB + Storage)
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const pdfPath = process.argv[2];
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok }); console.log(`${ok ? "✓" : "✗"} ${name} ${extra}`); };
const client = () => createClient(URL, KEY, { auth: { persistSession: false } });

async function signUp(email, name) {
  const c = client();
  const { error } = await c.auth.signUp({ email, password: "Test-pass-1234", options: { data: { display_name: name } } });
  if (error) throw error;
  return c;
}
const stamp = Date.now();
const owner = await signUp(`owner${stamp}@example.test`, "أسماء");
const viewer = await signUp(`viewer${stamp}@example.test`, "مستخدم");

const { data: oroles } = await owner.from("user_roles").select("role");
check("1. أول حساب يصبح المالكة", oroles?.[0]?.role === "owner", JSON.stringify(oroles));
const { data: vroles } = await viewer.from("user_roles").select("role");
check("2. الحساب الثاني مشاهد", vroles?.[0]?.role === "viewer");

const { data: bag, error: bagErr } = await owner.from("bags")
  .insert({ title: "حقيبة القيم - التعديل النهائي", description: "قيمة الصدق وقيمة الوفاء", tags: ["الصدق", "الوفاء"] })
  .select("id").single();
check("3. المالكة تنشئ حقيبة", !!bag && !bagErr, bagErr?.message ?? "");

const buf = readFileSync(pdfPath);
const sha = createHash("sha256").update(buf).digest("hex");
const path = `${bag.id}/${crypto.randomUUID()}.pdf`;
const { data: signed, error: sErr } = await owner.storage.from("originals").createSignedUploadUrl(path);
const { error: upErr } = await owner.storage.from("originals").uploadToSignedUrl(signed.path, signed.token, buf, { contentType: "application/pdf" });
check("4. رفع مباشر إلى حاوية الأصول", !sErr && !upErr, (sErr ?? upErr)?.message ?? "");
const { data: dl } = await owner.storage.from("originals").download(path);
const serverSha = createHash("sha256").update(Buffer.from(await dl.arrayBuffer())).digest("hex");
check("5. البصمة بعد التخزين تطابق الأصل", serverSha === sha, sha.slice(0, 12));
const { error: insErr } = await owner.from("bag_files").insert({
  bag_id: bag.id, folder_path: "2- قيمة الوفاء/المربي", file_name: "زاد المربي - رحلة الوفاء.pdf", kind: "pdf",
  mime_type: "application/pdf", size_bytes: buf.length, sha256: sha, storage_path: path });
check("6. تسجيل الملف كأصل", !insErr, insErr?.message ?? "");

const { data: upd } = await owner.from("bag_files").update({ file_name: "معدّل" }).eq("bag_id", bag.id).select();
const { data: del } = await owner.from("bag_files").delete().eq("bag_id", bag.id).select();
const { data: after } = await owner.from("bag_files").select("file_name").eq("bag_id", bag.id).single();
check("7. لا يمكن تعديل الأصل أو حذفه حتى من المالكة", (upd?.length ?? 0) === 0 && (del?.length ?? 0) === 0 && after.file_name === "زاد المربي - رحلة الوفاء.pdf");
const { error: ovErr } = await owner.storage.from("originals").update(path, Buffer.from("x"), { upsert: true });
const { data: rm } = await owner.storage.from("originals").remove([path]);
const { data: dl2 } = await owner.storage.from("originals").download(path);
const sha2 = dl2 ? createHash("sha256").update(Buffer.from(await dl2.arrayBuffer())).digest("hex") : "";
check("8. لا يمكن استبدال الملف المخزَّن أو حذفه", !!ovErr && sha2 === sha, `removed=${rm?.length ?? 0}`);

const { data: log } = await owner.from("audit_log").select("action").eq("entity_type", "bag_file");
const { data: jobs } = await owner.from("file_jobs").select("job_type,status");
check("9. سجل التدقيق ومهمة الاستخراج أُنشئا تلقائياً", log?.length === 1 && jobs?.some((j) => j.job_type === "extract_text"));

const { data: vb } = await viewer.from("bags").select("id");
check("10. المشاهد لا يرى الحقيبة الخاصة", (vb?.length ?? 0) === 0);
const { error: vInsBag } = await viewer.from("bags").insert({ title: "رفع من مستخدم" });
const { error: vUp } = await viewer.storage.from("originals").upload(`${bag.id}/hack.pdf`, buf);
check("11. المستخدم لا يستطيع رفع حقيبة أو ملف للمكتبة المركزية", !!vInsBag && !!vUp);
const { data: vdl } = await viewer.storage.from("originals").download(path);
check("12. المشاهد لا يستطيع تنزيل أصل حقيبة خاصة", !vdl);

const vid = (await viewer.auth.getUser()).data.user.id;
await owner.from("bags").update({ access: "limited", status: "ready" }).eq("id", bag.id);
await owner.from("access_grants").insert({ bag_id: bag.id, user_id: vid });
const { data: vb2 } = await viewer.from("bags").select("id");
const { data: vdl2 } = await viewer.storage.from("originals").download(path);
check("13. بعد منح الصلاحية يرى المستخدم الحقيبة ويفتح ملفها", vb2?.length === 1 && !!vdl2);

const { data: norm } = await owner.rpc("ar_normalize", { t: "الوَفاء" });
const { data: hits } = await owner.from("bags").select("id").textSearch("search", norm, { type: "plain", config: "simple" });
check("14. البحث العربي يتجاهل التشكيل", hits?.length >= 1);

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} ناجح`);
process.exit(failed ? 1 : 0);
