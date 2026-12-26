# المصادقة ودورة حياة الاشتراك

## 1. التسجيل الذاتي

`POST /auth/register` — في **معاملة واحدة**:

1. إنشاء `tenants` (الحالة `TRIAL`).
2. إنشاء `tenant_settings` بالإعدادات الافتراضية.
3. إنشاء `users` (role = `OWNER`).
4. إنشاء 4 صفوف `sms_type_settings` بالأوضاع الافتراضية:
   الغياب = تلقائي، التأخير = يدوي، تذكير السداد = يدوي، الإعلان = يدوي.
5. إرجاع access token فورًا (دخول مباشر بعد التسجيل).

```json
POST /api/v1/auth/register
{ "tenantName": "سنتر النور", "email": "teacher@example.com", "password": "StrongPass123", "fullName": "أ. محمد" }
```

```json
{ "accessToken": "eyJ...", "user": { "id": "...", "role": "OWNER" }, "tenant": { "id": "...", "status": "TRIAL" } }
```

## 2. الدخول

- `POST /auth/login` — للـTenant، بيرفض الحساب المؤرشف (401 برسالة واضحة).
- `POST /auth/super/login` — لإدارة المنصة بمفتاح توقيع مختلف.
- `GET /auth/me` — بيرجّع المستخدم + الـTenant + الإعدادات + حالة الاشتراك كاملة (الواجهة بتعتمد عليه في كل تحميل).
- `POST /auth/change-password`.

## 3. الحُرّاس (Guards)

| الحارس | النطاق | الوظيفة |
|---|---|---|
| `AuthGuard` | global (`APP_GUARD`) | يفك التوكن، يميز `user` عن `super`، يحمّل المستخدم، يرفض المؤرشف |
| `SubscriptionGuard` | على مسارات الكتابة | يمنع الإضافة/الرسائل لو الحالة `RESTRICTED` أو `ARCHIVED` |
| `RateLimitGuard` | أول حارس عالمي | يطبّق `@RateLimit()` على المسارات الحساسة ويرجّع `429` عند التجاوز |

!!! tip "ليه الـGuard عالمي؟"
    لو تركنا الحماية اختيارية، أول endpoint جديد هيتنسى. الـGuard العالمي يعني **الافتراضي محمي**،
    والاستثناء يحتاج `@Public()` صريح.

## 3.1 حدود المحاولات (Rate limiting)

| المسار | الحد | المفتاح |
|---|---|---|
| `POST /auth/register` | 5 / ساعة | IP |
| `POST /auth/login` | 10 / 15 دقيقة | IP + البريد |
| `POST /auth/super/login` | 5 / 15 دقيقة | IP |

التجاوز يرجّع `429` مع `code: RATE_LIMITED` و`retryAfterSeconds`، والواجهة بتعرض الرسالة العربية.
العدّاد في ذاكرة العملية (قرار [D-25](../decisions.md)) — كافي لحاوية واحدة، ولازم ينتقل لـRedis عند التوسع الأفقي.

## 4. دورة حياة الاشتراك

الحالة بتتحسب في `TenantsService.getSubscriptionState()`، والنتيجة بتتكاش 15 ثانية لكل حساب مع إبطال فوري
عند أي تغيير (قرار [D-27](../decisions.md)) — عشان الـGuard ما يعملش 3–4 استعلامات في كل طلب كتابة:

```text
dueDate      = (أول دورة) نهاية التجربة = createdAt + 7 أيام
             = (بعد كده) بداية الدورة الشهرية = ذكرى الإنشاء
graceEndsAt  = dueDate + gracePeriodDays (افتراضي 5)
archiveAt    = graceEndsAt + archiveAfterRestrictedDays (افتراضي 180)

record.status == CONFIRMED        → ACTIVE
now < dueDate                     → TRIAL
now < graceEndsAt                 → GRACE
now < archiveAt                   → RESTRICTED
غير كده                            → ARCHIVED
```

**الإعدادات القابلة للتغيير لكل حساب** (`PATCH /tenants/settings`):
`gracePeriodDays` · `archiveAfterRestrictedDays` · `studentBillingCycleType` · `blockAttendanceForUnpaidStudents` ·
`attendanceEditWindowDays` · `smsMode`.

## 5. ماذا تعني كل حالة عمليًا

| الحالة | الدخول | قراءة البيانات | إضافة/تعديل | إرسال SMS |
|---|---|---|---|---|
| TRIAL | ✅ | ✅ | ✅ | ✅ |
| ACTIVE | ✅ | ✅ | ✅ | ✅ |
| GRACE | ✅ | ✅ | ✅ | ✅ |
| RESTRICTED | ✅ | ✅ | ❌ | ❌ |
| ARCHIVED | ❌ (401) | ❌ | ❌ | ❌ |

## 6. الملفات

| الملف | المسؤولية |
|---|---|
| `modules/auth/auth.service.ts` | تسجيل/دخول/تغيير كلمة المرور/توقيع التوكن |
| `common/guards/auth.guard.ts` | الحارس العالمي |
| `modules/tenants/tenants.service.ts` | دورة الحياة + الإعدادات |
| `modules/tenants/guards/subscription.guard.ts` | منع الكتابة عند الإيقاف |
