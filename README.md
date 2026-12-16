# مصنع الحقائب التربوية والاستوديو الإبداعي

منصة عربية مجانية لإدارة الحقائب التربوية الأصلية وإنتاج منتجات مشتقة منها، مع حماية كاملة للمحتوى الأصلي.

## المرحلة 1 (الحالية): الأساس وإدارة الحقائب
- حسابات وأدوار (المالكة، مشرف، منتج محتوى، مشاهد). أول حساب يُنشأ يصبح المالكة.
- المكتبة المركزية: حقائب، تصنيفات، فئات عمرية، إتاحة (خاصة/محدودة/عامة).
- رفع ملفات ومجلدات كاملة (PDF، Office، صور، صوت، فيديو) مباشرة إلى التخزين، مع بصمة SHA-256 يُعاد حسابها في الخادم.
- الأصل لا يُعدَّل ولا يُحذف (Trigger + RLS + سياسات التخزين)، وسجل تدقيق لا يُحذف.
- عامل استخراج عربي (`workers/extract`) يصلح انعكاس رباط «لا» في PDF، ويكشف الآيات والمراجع والاقتباسات كنصوص محمية، ويستخدم OCR للصفحات غير المقروءة.
- شاشة مراجعة: «مطابق للأصل» أو «تصحيح» لمطابقة الأصل فقط، وكل تصحيح مسجَّل.
- عامل تحليل (`workers/analyze`) يكتب اقتراحات فقط (وسوم، قيم، فئات عمرية، ملخص، أنشطة) بانتظار قرار المالكة، مع سقف إنفاق شهري.
- بحث عربي يتجاهل التشكيل والهمزات في الحقائب وداخل نصوص الملفات.

## التشغيل محلياً
```bash
npm install
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,realtime,mailpit,supavisor,postgres-meta
cp .env.example .env.local   # ضعي PUBLISHABLE_KEY من مخرجات الأمر السابق
npm run build && npm start   # http://localhost:3000

# عامل الاستخراج (يحتاج poppler-utils وtesseract-ocr-ara وlibreoffice)
pip install -r workers/extract/requirements.txt
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SECRET_KEY=<SECRET_KEY> python workers/extract/worker.py

# عامل التحليل (يحتاج مفتاح Claude API)
pip install -r workers/analyze/requirements.txt
DATABASE_URL=... ANTHROPIC_API_KEY=... AI_MONTHLY_CAP_USD=60 python workers/analyze/analyze.py
```

## الاختبارات
```bash
set -a; . ./.env.local; set +a
node scripts/e2e-phase1.mjs path/to/file.pdf   # 14 اختباراً على Supabase حقيقي
```
اختبار الترحيلات على Postgres عادي: `supabase/tests/stub_supabase.sql` ثم ملفات `supabase/migrations` ثم `supabase/tests/phase1_protection_test.sql`.
