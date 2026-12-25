# خريطة الطريق والحالة

## 1. المراحل المعتمدة وحالتها

| # | المرحلة | الحالة | المخرج |
|---|---|---|---|
| 1 | Architecture & Planning | ✅ معتمدة | وثيقة المعمارية (قسم 11) |
| 2 | Database Design | ✅ معتمدة | 21 جدول + ERD + Prisma schema |
| 3 | Project Foundation | ✅ منفذة | monorepo + Docker + Prisma + Nest + React + `/health` |
| 4 | Authentication & Tenant Isolation | ✅ منفذة | تسجيل/دخول/JWT/Guards + اختبار عزل |
| 5 | Students & Guardians | ✅ منفذة | CRUD كامل + soft delete + قواعد الأرشفة |
| 6 | Payments & Billing | ✅ منفذة | Mark as Paid + Snapshot + دورة الحياة |
| 7 | Attendance | ✅ منفذة | Draft/Finalize/Reopen + نافذة تعديل + Audit |
| 8 | SMS Engine | ✅ منفذة | Queue + Worker + Adapters + Idempotency |
| 9 | Reports & Dashboard (+ Assessments) | ✅ منفذة | لوحة + تقارير + سجل زمني + تقييمات |
| 10 | Frontend & PWA | ✅ منفذة | 14 شاشة عربية RTL + Service Worker |
| 11 | Production Deployment | ✅ دليل كامل | [النشر](deployment.md) |
| 12 | Future Roadmap | 📄 موثقة | تحت |

## 2. إيه اللي متبقّي على المدى القريب (Backlog مرتب)

| الأولوية | البند | لماذا |
|---|---|---|
| P0 | اختيار مزوّد SMS وضبط `SMS_PROVIDER=http` | بدونها مفيش رسالة بتوصل لولي الأمر |
| P0 | حجز VPS + دومين + TLS | النظام جاهز للنشر، محتاج بيئة |
| P1 | Rate limiting + CAPTCHA على التسجيل | مذكور في PRD كتحسين لاحق؛ التسجيل مفتوح الآن |
| P1 | Refresh tokens + إدارة جلسات | يقلل أثر تسريب توكن 7 أيام |
| P1 | إشعار انتهاء التجربة للمدرس (بريد/واتساب) | يقلل التسرب بعد 7 أيام |
| P2 | تصدير Excel/PDF لكشوف الحضور والمدفوعات | طلب متوقع من المدرسين |
| P2 | فحص صحة الـWorker (metrics) | مراقبة أفضل في الإنتاج |

## 3. الميزات المؤجلة رسميًا (من PRD قسم 10)

- Parent Portal (دخول ولي الأمر).
- إشعارات واتساب بديل/إضافة للـSMS.
- بوابة دفع إلكترونية (Paymob/Fawry) لاشتراك المنصة.
- Proration في الفوترة.
- إشعارات الدرجات.
- Dashboards متقدمة / Ranking / تحليل تنبؤي.
- تعدد المستخدمين والأدوار داخل الـTenant.
- Redis / BullMQ / Cache / Rate limiting الفعلي.
- Row-Level Security على مستوى PostgreSQL.
- وقت الحصة الفعلي (مش أيام فقط).

## 4. خطة الترقية التقنية (عند النمو)

```mermaid
flowchart LR
    A[10 مدرس<br/>Docker Compose + VPS] --> B[100 مدرس<br/>نسخة API أفقية + BullMQ]
    B --> C[1000 مدرس<br/>Read replica + Cache + RLS]
```

1. **10 → 100:** استبدال الـWorker بـBullMQ + Redis، وإضافة `PROCESSING` state للطلبات، وتشغيل أكثر من نسخة API خلف Nginx.
2. **100 → 1000:** نسخة قراءة (read replica) للتقارير، كاش للوحة، تفعيل RLS كطبقة حماية إضافية، وفصل موديول التقارير كخدمة.
3. **دائمًا:** أي تعديل schema عبر migration، وأي ميزة جديدة باختبار عزل tenants.

## 5. سجل الإنجاز اليومي

التفاصيل الكاملة في [سجل التغييرات](changelog.md) — كل مرحلة ليها مدخل بتاريخها وقراراتها.
