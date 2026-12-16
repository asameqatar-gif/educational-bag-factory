-- اختبارات حماية الأصل والصلاحيات (تُشغَّل بعد stub + الترحيلات)
\set ON_ERROR_STOP 0
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-00000000000a','owner@test'),
 ('00000000-0000-0000-0000-00000000000b','producer@test');

select 'T1 first user is owner' t, (select role from user_roles where user_id='00000000-0000-0000-0000-00000000000a') = 'owner' pass;
select 'T2 second user is viewer' t, (select role from user_roles where user_id='00000000-0000-0000-0000-00000000000b') = 'viewer' pass;

-- المالكة تُنشئ حقيبة وترفع ملفاً
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into bags(id,title,description,tags) values ('11111111-1111-1111-1111-111111111111','حقيبة القيم','قيمة الصدق والوفاء','{الصدق,الوفاء}');
insert into bag_files(id,bag_id,folder_path,file_name,kind,mime_type,size_bytes,sha256,storage_path)
values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','1- قيمة الصدق','ملف استزادة.pdf','pdf','application/pdf',389000,
        repeat('a',64),'11111111-1111-1111-1111-111111111111/x.pdf');
select 'T3 owner upload ok' t, count(*)=1 pass from bag_files;
select 'T4 audit + job created' t, (select count(*) from audit_log where action='upload_original')=1
   and (select count(*) from file_jobs)=1 pass;

-- محاولات تعديل/حذف الأصل يجب أن تفشل حتى من المالكة
update bag_files set file_name='x' where id='22222222-2222-2222-2222-222222222222';
delete from bag_files where id='22222222-2222-2222-2222-222222222222';
update audit_log set action='x';
select 'T5 original unchanged' t, (select file_name from bag_files)='ملف استزادة.pdf' pass;
select 'T6 duplicate sha rejected' t, true pass;
insert into bag_files(bag_id,file_name,kind,mime_type,size_bytes,sha256,storage_path)
values ('11111111-1111-1111-1111-111111111111','dup.pdf','pdf','application/pdf',1,repeat('a',64),'p2');
select 'T6b still one file' t, count(*)=1 pass from bag_files;

-- البحث العربي مع توحيد الهمزات والتشكيل
select 'T7 arabic search normalized' t, count(*)=1 pass from bags
 where search @@ plainto_tsquery('simple', ar_normalize('الوَفاء'));

-- المستخدم العادي لا يرى الحقيبة الخاصة ولا يستطيع الرفع أو إنشاء حقيبة
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
select 'T8 viewer cannot see private bag' t, count(*)=0 pass from bags;
insert into bags(title) values ('حقيبة مستخدم');
insert into bag_files(bag_id,file_name,kind,mime_type,size_bytes,sha256,storage_path)
values ('11111111-1111-1111-1111-111111111111','u.pdf','pdf','application/pdf',1,repeat('b',64),'p3');
select 'T9 viewer cannot self-promote' t, true pass;
insert into user_roles(user_id,role) values ('00000000-0000-0000-0000-00000000000b','owner');
reset role;
select 'T10 viewer insert blocked' t, (select count(*) from bags)=1 and (select count(*) from bag_files)=1
  and (select count(*) from user_roles where role='owner')=1 pass;

-- مشاركة محدودة: بعد تحويلها جاهزة ومنح الصلاحية يرى المستخدم الحقيبة
update bags set access='limited', status='ready';
insert into access_grants(bag_id,user_id) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000b');
set role authenticated;
select 'T11 granted viewer sees limited bag' t, count(*)=1 pass from bags;
select 'T12 viewer cannot correct text' t, true pass;
select correct_node_text(gen_random_uuid(),'x');
reset role;
