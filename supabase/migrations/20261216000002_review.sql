-- تأكيد مطابقة النص المستخرج للأصل دون تعديله
create or replace function public.confirm_node(p_node uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('owner') then raise exception 'المراجعة للمالكة فقط'; end if;
  update public.content_nodes set reviewed = true where id = p_node;
  perform public.log_action('confirm_extraction', 'content_node', p_node::text, '{}'::jsonb);
end $$;

-- إعادة الاستخراج لملف (مثلاً بعد تحسين المستخرج): مهمة جديدة، والأسطر المراجَعة تبقى كما هي
create or replace function public.requeue_extraction(p_file uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner_or_admin() then raise exception 'غير مسموح'; end if;
  insert into public.file_jobs(bag_file_id, job_type) values (p_file, 'extract_text');
  perform public.log_action('requeue_extraction', 'bag_file', p_file::text, '{}'::jsonb);
end $$;

create or replace view public.file_review_stats with (security_invoker = true) as
select bag_file_id,
       count(*) filter (where node_type <> 'page' and extraction_method <> 'ocr') as lines,
       count(*) filter (where reviewed) as reviewed,
       count(*) filter (where is_protected) as protected,
       count(*) filter (where is_protected and not reviewed) as protected_unreviewed,
       count(*) filter (where confidence < 0.5 and not reviewed) as low_confidence
  from public.content_nodes group by bag_file_id;
