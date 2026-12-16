-- طلب تحليل حقيبة بالذكاء الاصطناعي، وتطبيق الاقتراح المقبول على البيانات الوصفية فقط (لا يمسّ الأصل)
create or replace function public.request_analysis(p_bag uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if not public.is_owner_or_admin() then raise exception 'غير مسموح'; end if;
  if exists (select 1 from public.analysis_runs where bag_id = p_bag and status in ('queued','running')) then
    raise exception 'يوجد تحليل قيد التنفيذ لهذه الحقيبة';
  end if;
  insert into public.analysis_runs(bag_id, model) values (p_bag, 'pending') returning id into rid;
  perform public.log_action('request_analysis', 'bag', p_bag::text, '{}'::jsonb);
  return rid;
end $$;

create or replace function public.decide_suggestion(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s public.ai_suggestions;
begin
  if not public.is_owner_or_admin() then raise exception 'غير مسموح'; end if;
  update public.ai_suggestions
     set status = case when p_accept then 'accepted'::public.suggestion_status else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'pending'
  returning * into s;
  if s.id is null then raise exception 'الاقتراح غير موجود أو سبق البتّ فيه'; end if;
  if p_accept then
    if s.kind in ('tag','value') then
      update public.bags set tags = array(select distinct unnest(tags || array[s.payload->>'label']))
       where id = s.bag_id;
    elsif s.kind = 'age_group' then
      insert into public.bag_age_groups(bag_id, age_group_id)
      select s.bag_id, g.id from public.age_groups g where g.name = s.payload->>'label'
      on conflict do nothing;
    elsif s.kind = 'summary' then
      update public.bags set description = s.payload->>'text' where id = s.bag_id and description = '';
    end if;
  end if;
  perform public.log_action(case when p_accept then 'accept_suggestion' else 'reject_suggestion' end,
    'ai_suggestion', p_id::text, jsonb_build_object('kind', s.kind, 'payload', s.payload));
end $$;

-- إنفاق الذكاء الاصطناعي هذا الشهر (لحماية سقف الميزانية)
create or replace view public.ai_spend_month with (security_invoker = true) as
select coalesce(sum(cost_usd), 0)::numeric(10,4) as usd
  from public.analysis_runs where created_at >= date_trunc('month', now());
