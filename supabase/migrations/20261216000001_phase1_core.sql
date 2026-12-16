-- =====================================================================
-- المرحلة 1: الأساس وإدارة الحقائب
-- مبادئ: الأصل غير قابل للتعديل، الذكاء الاصطناعي يكتب في ai_suggestions فقط،
-- سجل تدقيق لا يُحذف ولا يُعدّل.
-- =====================================================================
create extension if not exists pgcrypto;
create extension if not exists unaccent;

-- نص بحث موحّد: يزيل التشكيل والتطويل ويوحّد الهمزات والتاء المربوطة والألف المقصورة
create or replace function public.ar_normalize(t text)
returns text language sql immutable parallel safe as $$
  select translate(
    regexp_replace(coalesce(t,''), '[\u064B-\u0652\u0640\u0670]', '', 'g'),
    'أإآٱةى', 'اااايه')
$$;

create or replace function public.tags_text(t text[])
returns text language sql immutable parallel safe as $$ select coalesce(array_to_string(t, ' '), '') $$;

-- ---------- الأدوار والمستخدمون ----------
create type public.app_role as enum ('owner','admin','producer','viewer');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.has_role(r public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.user_roles where user_id = auth.uid() and role = r)
$$;

create or replace function public.is_owner_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.user_roles
                where user_id = auth.uid() and role in ('owner','admin'))
$$;

-- أول مستخدم يسجّل يصبح المالكة، والبقية مشاهدون حتى تمنحهم المالكة دوراً
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  if not exists (select 1 from public.user_roles where role = 'owner') then
    insert into public.user_roles(user_id, role) values (new.id, 'owner');
  else
    insert into public.user_roles(user_id, role) values (new.id, 'viewer');
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- سجل التدقيق (إضافة فقط) ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create or replace function public.forbid_change()
returns trigger language plpgsql as $$
begin
  raise exception 'هذا السجل محمي ولا يمكن تعديله أو حذفه (%).', tg_table_name
    using errcode = 'P0001';
end $$;

create trigger audit_log_immutable before update or delete on public.audit_log
for each row execute function public.forbid_change();

create or replace function public.log_action(p_action text, p_type text, p_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log(actor, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_type, p_id, coalesce(p_details,'{}'::jsonb));
$$;

-- ---------- التصنيفات والفئات العمرية ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  parent_id uuid references public.categories(id),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.age_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  min_age int,
  max_age int,
  sort_order int not null default 0
);

insert into public.age_groups(name, min_age, max_age, sort_order) values
  ('رياض الأطفال', 4, 6, 1),
  ('الابتدائية (١-٣)', 6, 9, 2),
  ('الابتدائية (٤-٦)', 9, 12, 3),
  ('الإعدادية', 12, 15, 4),
  ('الثانوية', 15, 18, 5),
  ('المربون وأولياء الأمور', null, null, 6);

insert into public.categories(name, sort_order) values
  ('القيم', 1), ('المهارات', 2), ('السلوك', 3), ('المعرفة', 4);

-- ---------- الحقائب ----------
create type public.bag_access as enum ('public','limited','private');
create type public.bag_status as enum ('draft','processing','ready','archived');

create table public.bags (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category_id uuid references public.categories(id),
  access public.bag_access not null default 'private',
  status public.bag_status not null default 'draft',
  tags text[] not null default '{}',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('simple'::regconfig, public.ar_normalize(coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || public.tags_text(tags)))
  ) stored
);
create index bags_search_idx on public.bags using gin(search);

create table public.bag_age_groups (
  bag_id uuid not null references public.bags(id) on delete cascade,
  age_group_id uuid not null references public.age_groups(id),
  primary key (bag_id, age_group_id)
);

create table public.access_grants (
  bag_id uuid not null references public.bags(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) default auth.uid(),
  granted_at timestamptz not null default now(),
  primary key (bag_id, user_id)
);

-- ---------- ملفات الحقيبة الأصلية (غير قابلة للتعديل) ----------
create type public.file_kind as enum ('pdf','docx','pptx','xlsx','image','audio','video','text','other');

create table public.bag_files (
  id uuid primary key default gen_random_uuid(),
  bag_id uuid not null references public.bags(id),
  folder_path text not null default '',          -- مثل: 1- قيمة الصدق/المرحلة الإبتدائية (١-٣)/الأسبوع ١
  file_name text not null,
  kind public.file_kind not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,             -- داخل حاوية originals
  version int not null default 1,
  supersedes uuid references public.bag_files(id), -- نسخة جديدة تشير إلى السابقة بدل استبدالها
  uploaded_by uuid not null default auth.uid() references auth.users(id),
  uploaded_at timestamptz not null default now(),
  unique (bag_id, sha256)
);

create trigger bag_files_immutable before update or delete on public.bag_files
for each row execute function public.forbid_change();

create or replace function public.audit_bag_file()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.log_action('upload_original', 'bag_file', new.id::text,
    jsonb_build_object('bag_id', new.bag_id, 'file_name', new.file_name, 'sha256', new.sha256, 'size', new.size_bytes));
  insert into public.file_jobs(bag_file_id, job_type) values (new.id, 'extract_text');
  return new;
end $$;

-- ---------- مهام المعالجة ----------
create type public.job_status as enum ('queued','running','done','failed');

create table public.file_jobs (
  id uuid primary key default gen_random_uuid(),
  bag_file_id uuid not null references public.bag_files(id),
  job_type text not null,                         -- extract_text | ocr | preview | analyze
  status public.job_status not null default 'queued',
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create trigger bag_files_after_insert after insert on public.bag_files
for each row execute function public.audit_bag_file();

-- ---------- المحتوى المستخرج (طبقة قراءة مشتقة من الأصل) ----------
create type public.node_type as enum ('section','page','heading','paragraph','activity','verse','hadith','quote','reference','image','table','other');

create table public.content_nodes (
  id uuid primary key default gen_random_uuid(),
  bag_file_id uuid not null references public.bag_files(id),
  parent_id uuid references public.content_nodes(id),
  node_type public.node_type not null default 'paragraph',
  ord int not null default 0,
  page_no int,
  text text not null default '',
  extraction_method text not null,                -- pdftotext | ocr | docx | manual
  confidence real,
  reviewed boolean not null default false,        -- راجعته المالكة وأكدت مطابقته للأصل
  is_protected boolean not null default false,    -- آية/حديث/نص قانوني/اقتباس: لا يُعدّل أبداً
  created_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('simple'::regconfig, public.ar_normalize(text))) stored
);
create index content_nodes_search_idx on public.content_nodes using gin(search);
create index content_nodes_file_idx on public.content_nodes(bag_file_id, ord);

-- النص المستخرج يُصحَّح فقط ليطابق الأصل، ويُسجَّل كل تصحيح
create table public.content_node_corrections (
  id bigint generated always as identity primary key,
  node_id uuid not null references public.content_nodes(id),
  old_text text not null,
  new_text text not null,
  reason text not null default 'مطابقة الأصل',
  corrected_by uuid not null default auth.uid() references auth.users(id),
  corrected_at timestamptz not null default now()
);
create trigger corrections_immutable before update or delete on public.content_node_corrections
for each row execute function public.forbid_change();

-- ---------- اقتراحات الذكاء الاصطناعي (لا تغيّر الأصل أبداً) ----------
create type public.suggestion_status as enum ('pending','accepted','rejected');

create table public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  bag_id uuid not null references public.bags(id),
  model text not null,
  input_tokens int, output_tokens int,
  cost_usd numeric(10,4),
  status public.job_status not null default 'queued',
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  analysis_run_id uuid references public.analysis_runs(id),
  bag_id uuid not null references public.bags(id),
  node_id uuid references public.content_nodes(id),
  kind text not null,          -- tag | value | age_group | summary | activity_type | metadata
  payload jsonb not null,
  status public.suggestion_status not null default 'pending',
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- عدّاد الاستخدام لحماية الميزانية ----------
create table public.usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  metric text not null,
  amount numeric not null default 0,
  primary key (user_id, day, metric)
);

-- ---------- updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger bags_touch before update on public.bags for each row execute function public.touch_updated_at();

-- ---------- صلاحية القراءة على الحقيبة ----------
create or replace function public.can_read_bag(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_owner_or_admin()
      or exists(select 1 from public.bags where id = b and access = 'public' and status = 'ready' and auth.uid() is not null)
      or exists(select 1 from public.access_grants g join public.bags x on x.id = g.bag_id
                where g.bag_id = b and g.user_id = auth.uid() and x.access = 'limited' and x.status = 'ready')
$$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_log enable row level security;
alter table public.categories enable row level security;
alter table public.age_groups enable row level security;
alter table public.bags enable row level security;
alter table public.bag_age_groups enable row level security;
alter table public.access_grants enable row level security;
alter table public.bag_files enable row level security;
alter table public.file_jobs enable row level security;
alter table public.content_nodes enable row level security;
alter table public.content_node_corrections enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.ai_suggestions enable row level security;
alter table public.usage_counters enable row level security;

create policy "profiles self or admin read" on public.profiles for select
  using (id = auth.uid() or public.is_owner_or_admin());
create policy "profiles self update" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "roles self or admin read" on public.user_roles for select
  using (user_id = auth.uid() or public.is_owner_or_admin());
create policy "roles owner manage" on public.user_roles for all
  using (public.has_role('owner')) with check (public.has_role('owner'));

create policy "audit admin read" on public.audit_log for select using (public.is_owner_or_admin());

create policy "categories read" on public.categories for select using (auth.uid() is not null);
create policy "categories admin write" on public.categories for all
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
create policy "age read" on public.age_groups for select using (auth.uid() is not null);
create policy "age admin write" on public.age_groups for all
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

-- الحقائب: المالكة/المشرف فقط يُنشئون ويعدّلون بيانات الحقيبة الوصفية
create policy "bags read" on public.bags for select using (public.can_read_bag(id));
create policy "bags owner insert" on public.bags for insert with check (public.is_owner_or_admin());
create policy "bags owner update" on public.bags for update
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());
-- لا توجد سياسة حذف: الحقيبة تُؤرشف ولا تُحذف

create policy "bag ages read" on public.bag_age_groups for select using (public.can_read_bag(bag_id));
create policy "bag ages write" on public.bag_age_groups for all
  using (public.is_owner_or_admin()) with check (public.is_owner_or_admin());

create policy "grants read" on public.access_grants for select
  using (user_id = auth.uid() or public.is_owner_or_admin());
create policy "grants write" on public.access_grants for all
  using (public.has_role('owner')) with check (public.has_role('owner'));

-- رفع الأصول: المالكة فقط (القرار 1)
create policy "files read" on public.bag_files for select using (public.can_read_bag(bag_id));
create policy "files owner insert" on public.bag_files for insert with check (public.has_role('owner'));

create policy "jobs admin read" on public.file_jobs for select using (public.is_owner_or_admin());

create policy "nodes read" on public.content_nodes for select
  using (exists(select 1 from public.bag_files f where f.id = bag_file_id and public.can_read_bag(f.bag_id)));
create policy "corrections admin read" on public.content_node_corrections for select using (public.is_owner_or_admin());

create policy "runs admin read" on public.analysis_runs for select using (public.is_owner_or_admin());
create policy "suggestions admin read" on public.ai_suggestions for select using (public.is_owner_or_admin());

create policy "usage self read" on public.usage_counters for select
  using (user_id = auth.uid() or public.is_owner_or_admin());

-- تصحيح النص المستخرج: دالة واحدة مضبوطة بدل UPDATE مباشر
create or replace function public.correct_node_text(p_node uuid, p_text text, p_reason text default 'مطابقة الأصل')
returns void language plpgsql security definer set search_path = public as $$
declare old text; prot boolean;
begin
  if not public.has_role('owner') then raise exception 'التصحيح للمالكة فقط'; end if;
  select text, is_protected into old, prot from public.content_nodes where id = p_node for update;
  if old is null then raise exception 'العنصر غير موجود'; end if;
  insert into public.content_node_corrections(node_id, old_text, new_text, reason) values (p_node, old, p_text, p_reason);
  update public.content_nodes set text = p_text, reviewed = true where id = p_node;
  perform public.log_action('correct_extraction', 'content_node', p_node::text,
    jsonb_build_object('protected', prot, 'reason', p_reason));
end $$;

create or replace function public.decide_suggestion(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner_or_admin() then raise exception 'غير مسموح'; end if;
  update public.ai_suggestions
     set status = case when p_accept then 'accepted'::public.suggestion_status else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'pending';
  perform public.log_action(case when p_accept then 'accept_suggestion' else 'reject_suggestion' end,
    'ai_suggestion', p_id::text, '{}'::jsonb);
end $$;

-- =====================================================================
-- التخزين: ثلاث حاويات منفصلة
-- =====================================================================
insert into storage.buckets (id, name, public) values
  ('originals','originals', false),
  ('projects','projects', false),
  ('published','published', false)
on conflict (id) do nothing;

-- الأصول: المالكة ترفع، لا تعديل ولا حذف لأحد
create policy "originals owner upload" on storage.objects for insert
  with check (bucket_id = 'originals' and public.has_role('owner'));
create policy "originals read" on storage.objects for select
  using (bucket_id = 'originals' and public.can_read_bag(((storage.foldername(name))[1])::uuid));

-- مشاريع المستخدمين: كل مستخدم في مجلده
create policy "projects own" on storage.objects for all
  using (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'projects' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "published read" on storage.objects for select
  using (bucket_id = 'published' and auth.uid() is not null);
create policy "published admin write" on storage.objects for insert
  with check (bucket_id = 'published' and public.is_owner_or_admin());
