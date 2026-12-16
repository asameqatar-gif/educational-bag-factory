-- =====================================================================
-- المرحلة 2: مصنع المحتوى
-- المشروع = منتج مشتق. يرتبط بالأصل بالإشارة (content_refs) لا بالنسخ.
-- نسخة العمل قابلة للتعديل وتحفظ مصدرها؛ النصوص المحمية تبقى مقفلة دائماً.
-- =====================================================================
create type public.project_status as enum ('draft','in_review','needs_changes','approved','rejected','published');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  source_bag_id uuid references public.bags(id),
  age_group_id uuid references public.age_groups(id),
  status public.project_status not null default 'draft',
  owner_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  can_edit boolean not null default true,
  primary key (project_id, user_id)
);

-- شجرة الوحدات: وحدة > درس > هدف/نشاط/مخرج
create type public.unit_kind as enum ('unit','lesson','objective','activity','output','assessment');

create table public.project_units (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.project_units(id) on delete cascade,
  kind public.unit_kind not null,
  title text not null,
  ord int not null default 0,
  document_id uuid,                     -- محتوى الوحدة (اختياري)
  created_at timestamptz not null default now()
);
create index project_units_tree on public.project_units(project_id, parent_id, ord);

-- ربط الأهداف بالأنشطة والمخرجات والتقويم
create table public.unit_links (
  from_unit uuid not null references public.project_units(id) on delete cascade,
  to_unit uuid not null references public.project_units(id) on delete cascade,
  relation text not null default 'achieved_by',   -- achieved_by | evidenced_by | assessed_by
  primary key (from_unit, to_unit, relation),
  check (from_unit <> to_unit)
);

-- المستندات وإصداراتها (كل حفظ إصدار جديد غير قابل للتعديل)
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  current_version int not null default 0,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.project_units add constraint project_units_document_fk
  foreign key (document_id) references public.documents(id) on delete set null;

create table public.document_versions (
  document_id uuid not null references public.documents(id) on delete cascade,
  version int not null,
  content jsonb not null,             -- مستند TipTap
  plain_text text not null default '',
  note text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (document_id, version)
);
create trigger document_versions_immutable before update on public.document_versions
for each row execute function public.forbid_change();

-- الإشارات إلى الأصل داخل المستندات (للتتبع، والتحقق أن النص المحمي لم يتغير)
create type public.ref_mode as enum ('reference','working_copy');

create table public.content_refs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  block_id text not null,                          -- معرف الكتلة داخل مستند TipTap
  node_ids uuid[] not null check (cardinality(node_ids) > 0),
  mode public.ref_mode not null default 'reference',
  source_hash text not null,                       -- بصمة نص الأصل وقت السحب
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique (document_id, block_id)
);

-- مقترحات تعديل منفصلة (من عضو أو من الذكاء الاصطناعي) لا تُدمج إلا بقبول صاحب المشروع
create table public.document_suggestions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  base_version int not null,
  block_id text,
  proposed_text text not null,
  rationale text not null default '',
  source text not null default 'user',             -- user | ai
  status public.suggestion_status not null default 'pending',
  created_by uuid default auth.uid() references auth.users(id),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- الصلاحيات ----------
create or replace function public.can_create_projects()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.user_roles where user_id = auth.uid() and role in ('owner','admin','producer'))
$$;

create or replace function public.can_edit_project(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.projects where id = p and owner_id = auth.uid())
      or exists(select 1 from public.project_members where project_id = p and user_id = auth.uid() and can_edit)
$$;

create or replace function public.can_read_project(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_edit_project(p)
      or exists(select 1 from public.project_members where project_id = p and user_id = auth.uid())
      or (public.is_owner_or_admin() and exists(select 1 from public.projects where id = p and status <> 'draft'))
$$;

create or replace function public.doc_project(d uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select project_id from public.documents where id = d
$$;

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_units enable row level security;
alter table public.unit_links enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.content_refs enable row level security;
alter table public.document_suggestions enable row level security;

-- owner_id مباشرة لأن دالة القراءة لا ترى الصف الجديد أثناء INSERT ... RETURNING
create policy "projects read" on public.projects for select using (owner_id = auth.uid() or public.can_read_project(id));
create policy "projects create" on public.projects for insert
  with check (public.can_create_projects() and owner_id = auth.uid()
              and (source_bag_id is null or public.can_read_bag(source_bag_id)));
-- تغيير الحالة إلى معتمد/منشور يتم عبر سير المراجعة (مرحلة لاحقة) لا بتعديل مباشر
create policy "projects update" on public.projects for update
  using (public.can_edit_project(id))
  with check (public.can_edit_project(id) and status in ('draft','in_review'));
create policy "projects delete draft" on public.projects for delete using (owner_id = auth.uid() and status = 'draft');

create policy "members read" on public.project_members for select using (public.can_read_project(project_id));
create policy "members manage" on public.project_members for all
  using (exists(select 1 from public.projects where id = project_id and owner_id = auth.uid()))
  with check (exists(select 1 from public.projects where id = project_id and owner_id = auth.uid()));

create policy "units read" on public.project_units for select using (public.can_read_project(project_id));
create policy "units write" on public.project_units for all
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

create policy "links read" on public.unit_links for select
  using (exists(select 1 from public.project_units u where u.id = from_unit and public.can_read_project(u.project_id)));
create policy "links write" on public.unit_links for all
  using (exists(select 1 from public.project_units u where u.id = from_unit and public.can_edit_project(u.project_id)))
  with check (exists(select 1 from public.project_units a join public.project_units b on b.id = to_unit
                     where a.id = from_unit and a.project_id = b.project_id and public.can_edit_project(a.project_id)));

create policy "docs read" on public.documents for select using (created_by = auth.uid() or public.can_read_project(project_id));
create policy "docs write" on public.documents for insert with check (public.can_edit_project(project_id));
create policy "docs rename" on public.documents for update
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));
create policy "docs delete" on public.documents for delete using (public.can_edit_project(project_id));

create policy "versions read" on public.document_versions for select using (public.can_read_project(public.doc_project(document_id)));
create policy "refs read" on public.content_refs for select using (public.can_read_project(public.doc_project(document_id)));
create policy "dsugg read" on public.document_suggestions for select using (public.can_read_project(public.doc_project(document_id)));
create policy "dsugg create" on public.document_suggestions for insert
  with check (public.can_read_project(public.doc_project(document_id)) and source = 'user');

-- ---------- حفظ إصدار جديد (مع التحقق من سلامة الإشارات إلى الأصل) ----------
-- p_refs: [{block_id, node_ids:[uuid], mode, text}] كما تظهر في المستند
create or replace function public.save_document_version(p_doc uuid, p_content jsonb, p_plain text, p_note text, p_refs jsonb, p_base int)
returns int language plpgsql security definer set search_path = public as $$
declare
  v int; r jsonb; nodes uuid[]; src text; prot boolean; proj uuid;
begin
  select project_id, current_version into proj, v from public.documents where id = p_doc for update;
  if proj is null or not public.can_edit_project(proj) then raise exception 'غير مسموح'; end if;
  if v <> p_base then raise exception 'تغيّر المستند منذ فتحه (الإصدار %). حدّثي الصفحة قبل الحفظ.', v using errcode = 'P0002'; end if;

  for r in select * from jsonb_array_elements(coalesce(p_refs, '[]'::jsonb)) loop
    nodes := array(select jsonb_array_elements_text(r->'node_ids')::uuid);
    -- يجب أن يستطيع المستخدم قراءة كل عقدة مرجعية
    if exists (select 1 from unnest(nodes) n
               where not exists (select 1 from public.content_nodes c join public.bag_files f on f.id = c.bag_file_id
                                 where c.id = n and public.can_read_bag(f.bag_id))) then
      raise exception 'إشارة إلى محتوى غير متاح لك';
    end if;
    select string_agg(c.text, E'\n' order by c.ord), bool_or(c.is_protected) into src, prot
      from public.content_nodes c where c.id = any(nodes);
    -- كتلة «إشارة» يجب أن تطابق الأصل حرفياً، وكذلك أي نص محمي حتى في نسخة العمل
    if (r->>'mode' = 'reference' or prot) and coalesce(r->>'text','') <> src then
      raise exception 'لا يمكن تغيير نص الأصل في كتلة مرتبطة به%', case when prot then ' (نص محمي)' else '' end
        using errcode = 'P0003';
    end if;
    insert into public.content_refs(document_id, block_id, node_ids, mode, source_hash)
    values (p_doc, r->>'block_id', nodes, (r->>'mode')::public.ref_mode, encode(sha256(convert_to(src, 'UTF8')), 'hex'))
    on conflict (document_id, block_id) do update set mode = excluded.mode;
  end loop;
  -- الإشارات التي حُذفت كتلها من المستند
  delete from public.content_refs where document_id = p_doc
     and block_id not in (select x->>'block_id' from jsonb_array_elements(coalesce(p_refs,'[]'::jsonb)) x);

  v := v + 1;
  insert into public.document_versions(document_id, version, content, plain_text, note)
  values (p_doc, v, p_content, coalesce(p_plain,''), coalesce(p_note,''));
  update public.documents set current_version = v, updated_at = now() where id = p_doc;
  return v;
end $$;

create or replace function public.decide_document_suggestion(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare d uuid;
begin
  select document_id into d from public.document_suggestions where id = p_id;
  if d is null or not public.can_edit_project(public.doc_project(d)) then raise exception 'غير مسموح'; end if;
  update public.document_suggestions
     set status = case when p_accept then 'accepted'::public.suggestion_status else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id and status = 'pending';
end $$;

-- منح دور منتج محتوى (للمالكة)
create or replace function public.set_user_role(p_user uuid, p_role public.app_role, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('owner') then raise exception 'للمالكة فقط'; end if;
  if p_role = 'owner' then raise exception 'لا يمكن منح دور المالكة'; end if;
  if p_on then
    insert into public.user_roles(user_id, role, granted_by) values (p_user, p_role, auth.uid()) on conflict do nothing;
  else
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
  perform public.log_action(case when p_on then 'grant_role' else 'revoke_role' end, 'user', p_user::text,
                            jsonb_build_object('role', p_role));
end $$;
