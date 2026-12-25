# المعمارية

## 1. نظرة عامة

```mermaid
flowchart LR
    U[متصفح الموبايل / PWA] -->|HTTPS| W[React + Vite]
    W -->|REST /api/v1| A[NestJS API]
    A --> P[(PostgreSQL)]
    A --> Q[[sms_requests queue]]
    Q --> K[SMS Worker]
    K --> G[مزوّد SMS]
```

- **Modular Monolith**: تطبيق NestJS واحد بموديولات واضحة الحدود (مش microservices — الفريق فرد وحجم الاستخدام لا يبرر التكلفة).
- **Frontend منفصل**: React + Vite، يتكلم REST فقط — يسهّل إضافة تطبيق موبايل (Capacitor) لاحقًا بنفس الـAPI.
- **قاعدة بيانات واحدة، schema واحدة، `tenant_id` في كل جدول** (Shared Database / Shared Schema).

## 2. دورة حياة الطلب (وعزل الـTenants)

```mermaid
sequenceDiagram
    participant C as العميل
    participant G as AuthGuard (global)
    participant S as Service
    participant D as PostgreSQL
    C->>G: Authorization: Bearer <JWT>
    G->>G: يفك التوكن ويقرأ userId + tenantId من التوكن فقط
    G->>D: يجيب المستخدم + الـTenant
    G->>S: request.auth = { userId, tenantId, role }
    S->>D: كل استعلام فيه where: { tenantId, id }
    D-->>S: صف واحد أو لا شيء
    S-->>C: 404 لو السجل مش بتاع الـTenant ده
```

**قواعد ملزمة:**
1. `tenantId` **لا يُقرأ أبدًا** من body/query/params — من التوكن الموقّع فقط.
2. جلب سجل بمعرّف يتأكد من الملكية: `findFirst({ where: { id, tenantId } })` — وليس `findUnique({ where: { id } })`.
3. السجل اللي مش بتاع الـTenant يرجّع **404** مش 403 (مانسرّبش وجوده).
4. Super Admin مسار توكن منفصل بمفتاح توقيع مختلف، وممنوع يستخدم مسارات المدرسين (403) والعكس.

## 3. الموديولات وحدودها

```mermaid
flowchart TD
    Auth --> Tenants
    Auth --> Audit
    Students --> Tenants
    Guardians --> Tenants
    ClassGroups --> Tenants
    Payments --> Students
    Payments --> Tenants
    Billing --> Payments
    Billing --> Tenants
    Attendance --> Payments
    Attendance --> Sms
    Attendance --> Audit
    Sms --> Tenants
    Assessments --> ClassGroups
    Notes --> Students
    Reports --> Payments
    Reports --> Sms
    Reports --> Tenants
    SuperAdmin --> Billing
    SuperAdmin --> Tenants
```

| الموديول | المسؤولية | يمتلك جداول |
|---|---|---|
| `auth` | تسجيل، دخول، JWT، تغيير كلمة المرور، دخول الإدارة | — |
| `tenants` | دورة حياة الاشتراك، الإعدادات | `tenants`, `tenant_settings` |
| `students` | CRUD الطلاب + الأرشفة | `students` |
| `guardians` | أولياء الأمور وأرقامهم | `guardians`, `guardian_phones` |
| `class-groups` | المجموعات وأيام الحصص | `class_groups`, `class_group_session_days` |
| `payments` | دفع الطالب (Mark as Paid) | `payment_records` |
| `billing` | فواتير المنصة (Snapshot) | `billing_records` |
| `attendance` | الجلسات والحضور والاعتماد | `attendance_sessions`, `attendance_records` |
| `sms` | الطابور + الـWorker + المزوّدون | `sms_requests`, `sms_attempts`, `sms_type_settings` |
| `assessments` | الفئات والتقييمات والدرجات | `assessment_categories`, `assessments`, `assessment_results` |
| `notes` | ملاحظات الطالب | `notes` |
| `reports` | لوحة، تقارير، سجل زمني | — (قراءة فقط) |
| `audit` | سجل التدقيق (خدمة مشتركة) | `audit_logs` |
| `super-admin` | إدارة المنصة والتحصيل | — |
| `health` | فحص الصحة | — |

**قاعدة التواصل:** أي موديول يحتاج بيانات موديول تاني يستدعي **الـService المُصدَّر** منه، مش يكتب استعلام على جدوله.

## 4. الأنظمة الزمنية (أهم نقطة لتفادي الأخطاء)

كل التواريخ تُخزَّن **UTC** في القاعدة، وكل القواعد التجارية تُحسب بتوقيت **Africa/Cairo**.
كل الحسابات في ملف واحد: `apps/api/src/common/utils/dates.ts` + `billing-period.ts`.

| النظام الزمني | القاعدة | مكان الحساب |
|---|---|---|
| تجربة الـTenant | 7 أيام من تاريخ الإنشاء | `computeTrialEnd` |
| دورة فوترة الـTenant | ذكرى شهرية من تاريخ الإنشاء (لا تنزلق في الشهور القصيرة) | `computeBillingPeriod` |
| مهلة السداد | من تاريخ الاستحقاق + `gracePeriodDays` | `TenantsService.getSubscriptionState` |
| الأرشفة | من دخول Restricted + `archiveAfterRestrictedDays` | نفس المكان |
| شهر الطالب | شهر ميلادي موحّد **أو** ذكرى انضمام الطالب (إعداد) | `PaymentsService.computeStudentCycle` |
| نافذة تعديل الحضور | من وقت الاعتماد + `attendanceEditWindowDays` | `AttendanceService.reopen` |
| يوم الحصة | يوم محلي بتوقيت القاهرة | `toCivil` / `localWeekdayName` |

## 5. دورة حياة اشتراك الحساب

```mermaid
stateDiagram-v2
    [*] --> TRIAL: تسجيل (7 أيام)
    TRIAL --> GRACE: انتهت التجربة بدون سداد
    GRACE --> RESTRICTED: انتهت المهلة (5 أيام)
    RESTRICTED --> ARCHIVED: انتهت مدة الأرشفة (180 يوم)
    TRIAL --> ACTIVE: تأكيد الدفع
    GRACE --> ACTIVE: تأكيد الدفع
    RESTRICTED --> ACTIVE: تأكيد الدفع
    ARCHIVED --> ACTIVE: إعادة تفعيل من الإدارة
```

- الحالة **تُحسب عند كل قراءة** (`getSubscriptionState`) وتُحفظ عند التغيّر — يعني مفيش خطر إن Cron فات.
- **Restricted**: قراءة كاملة، بدون إضافة طلاب أو إرسال SMS.
- **Archived**: ممنوع الدخول أصلًا (401) لحد ما الإدارة تعيد التفعيل.
- لا يوجد Hard Delete تلقائي أبدًا.

## 6. نظام الرسائل (Queue/Worker)

```mermaid
sequenceDiagram
    participant T as المدرس
    participant A as API
    participant DB as sms_requests
    participant W as Worker
    participant P as مزوّد SMS
    T->>A: اعتماد الحضور
    A->>DB: إنشاء طلبات SMS (ABSENT فقط حسب الإعداد)
    Note over A,DB: مفيش إرسال من الطلب نفسه أبدًا
    W->>DB: يقرأ PENDING كل 15 ثانية
    W->>P: إرسال
    P-->>W: نجاح/فشل
    W->>DB: sms_attempts + SENT/FAILED/PENDING (إعادة محاولة)
```

- **Idempotency**: قيد فريد على `(source_type, source_id, student_id, message_type)` يمنع تكرار الرسالة عند إعادة الاعتماد.
- **Reopen** يلغي الطلبات المعلقة لنفس الجلسة تلقائيًا.
- **بدون مستلم**: تُسجَّل `NO_RECIPIENT` ومش فشل إرسال، ومش بتمنع اعتماد الحضور.
- استبدال الـWorker بـBullMQ/Redis لاحقًا = تعديل ملف واحد (`sms/worker/sms.worker.ts`).

## 7. الأمان

| الخطر | التخفيف |
|---|---|
| تسريب بيانات بين tenants | توكن فقط + فلتر `tenantId` إجباري + اختبار عزل في CI |
| IDOR | كل جلب بالمعرّف مع فحص ملكية الـtenant |
| تخمين كلمة المرور | bcrypt (10 rounds) + رسائل خطأ موحّدة |
| تسرّب جلسة الإدارة | مفتاح توقيع منفصل + عمر توكن أقصر (يوم) |
| رؤوس HTTP | helmet |
| تحقق المدخلات | `class-validator` + `ValidationPipe` (whitelist) |
| بيانات أولياء الأمور | أرقام الهواتف لا تظهر في أي endpoint عام؛ كلها داخل الـtenant |

## 8. القيود المعروفة (Known Limitations)

1. **Worker واحد**: التصميم يفترض عملية API واحدة. عند التوسع الأفقي لازم BullMQ أو `SELECT … FOR UPDATE SKIP LOCKED` مع حالة `PROCESSING` (موثّق في [القرارات](decisions.md)).
2. **Access token فقط** بدون refresh token.
3. **مفيش Rate limiting** على التسجيل (مخطط في PRD كتحسين لاحق).
4. **الوقت الفعلي للحصة** غير موجود (PRD: أيام فقط).
5. **مفيش RLS** على مستوى PostgreSQL (طبقة مستقبلية).
