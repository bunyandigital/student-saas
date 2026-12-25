# المدفوعات والفوترة

الموديولين منفصلين تمامًا: **Payments** (ولي الأمر → المدرس) و**Billing** (المدرس → المنصة).

## 1. دفعات الطلاب (Payments)

### دورة الشهر — إعداد على مستوى الـTenant

| النوع | المعنى |
|---|---|
| `CALENDAR_MONTH` (افتراضي) | شهر ميلادي موحّد لكل الطلاب (من أول الشهر لأول الشهر اللي بعده بتوقيت القاهرة) |
| `STUDENT_ANNIVERSARY` | ذكرى شهرية من تاريخ انضمام كل طالب |

### تسجيل دفعة

```json
POST /api/v1/payments
{ "studentId": "uuid", "amount": 350, "note": "دفع كاش" }
```

- `amount` اختياري → الافتراضي سعر المجموعة (`default_monthly_price`)؛ قابل للتعديل يدويًا (PRD 5.3.أ).
- لو دفعة لنفس الشهر موجودة، بتتحدّث (upsert على `student_id + cycle_period_start`) — مفيش تكرار.
- كل دفعة بتتسجل في Audit بالفعل `MARKED_PAID` مع القيمة القديمة والجديدة.

### قراءة الحالة

| المسار | النتيجة |
|---|---|
| `GET /payments/students?status=paid` أو `unpaid` أو `all` | كل طالب + دورته الحالية + حالته + مبلغه |
| `GET /payments/summary` | مسدد/غير مسدد/المحصّل/المتوقع/المتبقي |
| `GET /payments/students/:id/history` | كل دفعات الطالب |

**الحالة مشتقة لا مخزنة**: `PAID` معناها وجود `PaymentRecord` لدورة الطالب الحالية، وغير كده `PENDING`.
ده بيمنع أي تعارض بين «عمود حالة» وبين سجل الدفع الفعلي.

## 2. فواتير المنصة (Billing)

### Snapshot Billing

- السعر: **1 جنيه لكل طالب Active شهريًا** (`PRICE_PER_ACTIVE_STUDENT`).
- **Active Student** = طالب له `payment_record` بدأت دورته داخل دورة الفوترة الخاصة بالـTenant (بغض النظر عن أرشفته لاحقًا).
- الفاتورة تُنشأ **مرة واحدة** عند الاستحقاق، وتُجمّد العدد والسعر، ولا تُعاد الحسبة أبدًا.

```json
GET /api/v1/billing/overview
{
  "status": "TRIAL",
  "pricePerStudent": 1,
  "currentPeriod": { "start": "...", "end": "...", "isFirstPeriod": true },
  "dueDate": "...",
  "liveActiveStudentCount": 3,
  "amountDueNow": 3,
  "currentRecord": null
}
```

### التحصيل (يدوي بالكامل)

1. المدرس يحوّل المبلغ (فودافون كاش/تحويل بنكي) خارج النظام.
2. إدارة المنصة تفتح `/admin` وتضغط **تأكيد الدفع** على سجل الفاتورة.
3. الحالة تتحوّل `ACTIVE` فورًا، والـ`billing_record` يبقى `CONFIRMED` مع من أكّد وامتى.

| المسار (إدارة المنصة) | الوظيفة |
|---|---|
| `GET /super-admin/tenants` | كل الحسابات + حالتها + فاتورتها الحالية |
| `GET /super-admin/stats` | عدد الحسابات، توزيع الحالات، إجمالي المستحق |
| `POST /super-admin/billing/run` | توليد فواتير كل الدورات المستحقة دفعة واحدة |
| `POST /super-admin/billing/:id/confirm` | تأكيد دفع فاتورة |
| `POST /super-admin/tenants/:id/status` | تغيير الحالة يدويًا (تفعيل/إيقاف/أرشفة) |

## 3. ليه مفيش Proration؟

قرار PRD صريح: أي طالب دفع خلال الدورة يُحتسب كاملًا حتى لو انضم في آخر يوم. السبب: بساطة الحساب
وتفادي نزاعات على مبالغ صغيرة، والهدف 10 مدرسين.

## 4. الملفات

`modules/payments/*` (حساب الدورة + التسجيل + الملخص) ·
`modules/billing/*` (الـSnapshot + التأكيد) ·
`common/utils/billing-period.ts` (الحساب الزمني المشترك).
