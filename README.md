# منصة إدارة الطلاب — Student Management SaaS

نظام SaaS متعدد المستأجرين (Multi-Tenant) لإدارة طلاب الدروس الخصوصية والسناتر في مصر:
حضور، مدفوعات، رسائل SMS لأولياء الأمور، تقييمات مرنة، وتقارير — بديل كامل للدفتر الورقي.

**التوثيق الكامل:** https://bunyandigital.github.io/student-saas/

## المزايا

- **حساب مستقل لكل مدرس/سنتر** مع عزل بيانات صارم (لا يمكن لأي حساب رؤية بيانات حساب آخر).
- **الحضور**: مسودة تُحفظ فورًا → اعتماد مع ملخص → إعادة فتح خلال نافذة تعديل → سجل تدقيق كامل.
- **المدفوعات**: تسجيل دفعة بمبلغ افتراضي من سعر المجموعة، وحالة السداد مشتقة من سجل الدفع.
- **الرسائل**: طابور + Worker منفصل، وضع تجربة/حقيقي، إعادة محاولة، ومنع تكرار تلقائي.
- **التقييمات**: كل مدرس يبني فئاته وتقييماته ودرجاته، مع إحصائيات تراكمية.
- **اشتراك المنصة**: 1 جنيه لكل طالب نشط شهريًا، فواتير Snapshot + تأكيد يدوي من لوحة الإدارة.
- **واجهة عربية RTL** موبايل أولًا، قابلة للتثبيت كـPWA.

## التقنيات

| الطبقة | التقنية |
|---|---|
| Backend | NestJS 11 + Prisma 6 + PostgreSQL 16 |
| Frontend | React 18 + Vite 6 + TypeScript (RTL) |
| Auth | JWT (مفتاح منفصل لحسابات الإدارة) |
| Docs | MkDocs Material (عربي RTL) على GitHub Pages |

## التشغيل السريع

```bash
git clone https://github.com/bunyandigital/student-saas.git
cd student-saas
cp .env.example .env

# الطريقة الأولى: Docker
docker compose up -d
docker compose exec api npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
docker compose exec api npx ts-node prisma/seed.ts

# الطريقة الثانية: بدون Docker
npm install
npm run dev:db      # PostgreSQL مدمج
npm run db:migrate && npm run db:seed
npm run dev         # api + web
```

- الواجهة: http://localhost:5173
- API: http://localhost:3000/api/v1
- Swagger: http://localhost:3000/docs

**حسابات تجريبية بعد `seed`:**

| الحساب | البريد | كلمة المرور |
|---|---|---|
| مدرس | `demo@student-saas.local` | `Demo@12345` |
| إدارة المنصة | `admin@student-saas.local` | `Admin@12345` |

## الاختبارات

```bash
npm test            # اختبارات الوحدة
npm run test:e2e    # اختبارات التكامل (تحتاج قاعدة بيانات)
```

8 اختبارات تكامل تغطي: عزل الـtenants، دورة الحضور كاملة، إلغاء الرسائل عند إعادة الفتح،
منع حضور غير المسدد، حساب الفوترة، صلاحيات الإدارة، وسجل التدقيق.

## بنية المشروع

```text
student-saas/
├── apps/
│   ├── api/          # NestJS: 15 موديول + Prisma + اختبارات
│   └── web/          # React + Vite: 14 شاشة عربية RTL + PWA
├── docs/             # موقع التوثيق (MkDocs) + سجل العمل
├── scripts/          # dev-db (PostgreSQL مدمج) + sync
├── docker-compose.yml / docker-compose.prod.yml
└── .env.example
```

## التوثيق

| الصفحة | المحتوى |
|---|---|
| [الملخص التنفيذي](https://bunyandigital.github.io/student-saas/) | إيه اللي اتبني/شغال/ناقص + قرارات مطلوبة |
| [البدء السريع](https://bunyandigital.github.io/student-saas/getting-started/) | تشغيل في 10 دقايق |
| [المعمارية](https://bunyandigital.github.io/student-saas/architecture/) | الموديولات وعزل الـtenants والأنظمة الزمنية |
| [قاعدة البيانات](https://bunyandigital.github.io/student-saas/database/) | الـ21 جدول والعلاقات |
| [قرارات التصميم](https://bunyandigital.github.io/student-saas/decisions/) | 24 قرار وليه |
| [النشر](https://bunyandigital.github.io/student-saas/deployment/) | دليل إنتاج كامل + نسخ احتياطي |
| [باقة «المدرس يملك المنصة»](https://bunyandigital.github.io/student-saas/white-label/) | نسخة مستقلة + تسعير |

## الترخيص

كود خاص — كل الحقوق محفوظة. الاستخدام مسموح بموجب اتفاق مع صاحب المشروع.

## الحالة

المراحل 1–11 مكتملة. الناقص: مزوّد SMS حقيقي + النشر على سيرفر (دليل جاهز).
