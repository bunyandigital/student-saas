# قاعدة البيانات

**مصدر الحقيقة الوحيد:** `apps/api/prisma/schema.prisma` (منقول حرفيًا من وثيقة Database Design المعتمدة).
الـERD البصري الكامل في `Database-Design-Diagrams.md`. أي تعارض بين أي مستند والـschema → **الـschema يكسب**.

## 1. المبادئ

| المبدأ | التطبيق |
|---|---|
| Multi-Tenant من اليوم الأول | `tenant_id` في كل جدول أساسي (ما عدا `tenants` و`super_admin_users`) |
| UUID v7 كمفاتيح | `@default(uuid(7)) @db.Uuid` — قابل للفرز زمنيًا فتفادي تفتت الـindex |
| تدقيق قياسي | `created_at` و`updated_at` في كل الجدول |
| Soft Delete محصور | `archived_at` فقط في: students, guardians, guardian_phones, class_groups, assessment_categories, assessments, assessment_results |
| Data-Driven للقابل للتخصيص | فئات التقييم جدول يبنيه المدرس — بينما الحضور/الاشتراك/الرسائل Enums مغلقة |
| Decimal للمبالغ | `Decimal(10,2)` للمدفوعات و`Decimal(6,2)` للدرجات |

## 2. الجدول المرجعي (21 جدول)

| # | الجدول | الموديول | Soft Delete | أهم قيد/index |
|---|---|---|---|---|
| 1 | `tenants` | Tenants | — (status + archived_at) | `status`, `(status, restricted_at)` |
| 2 | `tenant_settings` | Tenants | — | `tenant_id` UNIQUE (1:1) |
| 3 | `users` | Auth | — | `email` UNIQUE، `tenant_id` UNIQUE (مؤقت) |
| 4 | `super_admin_users` | Super Admin | — | `email` UNIQUE، بدون tenant_id |
| 5 | `class_groups` | ClassGroups | ✅ | `(tenant_id, archived_at)` |
| 6 | `class_group_session_days` | ClassGroups | — | `(class_group_id, day_of_week)` UNIQUE |
| 7 | `guardians` | Guardians | ✅ | `tenant_id` |
| 8 | `guardian_phones` | Guardians | ✅ | `(guardian_id, is_primary)` |
| 9 | `students` | Students | ✅ | `(tenant_id, class_group_id)` |
| 10 | `payment_records` | Payments | — | `(student_id, cycle_period_start)` UNIQUE |
| 11 | `billing_records` | Billing | — | `(tenant_id, period_start)` UNIQUE |
| 12 | `attendance_sessions` | Attendance | — | `(class_group_id, session_date)` UNIQUE |
| 13 | `attendance_records` | Attendance | — | `(attendance_session_id, student_id)` UNIQUE |
| 14 | `audit_logs` | Audit | — | `(tenant_id, entity_type, entity_id)` |
| 15 | `sms_type_settings` | SMS | — | `(tenant_id, message_type)` UNIQUE |
| 16 | `sms_requests` | SMS | — | `(source_type, source_id, student_id, message_type)` UNIQUE |
| 17 | `sms_attempts` | SMS | — | `(sms_request_id, attempt_number)` UNIQUE |
| 18 | `assessment_categories` | Assessments | ✅ | `(tenant_id, archived_at)` |
| 19 | `assessments` | Assessments | ✅ | `category_id` |
| 20 | `assessment_results` | Assessments | ✅ | `(assessment_id, student_id)` UNIQUE |
| 21 | `notes` | Notes | — | `student_id` |

## 3. خريطة العلاقات الأساسية

```mermaid
erDiagram
    TENANTS ||--|| TENANT_SETTINGS : "1:1"
    TENANTS ||--o{ USERS : "1:N (واحد الآن)"
    TENANTS ||--o{ CLASS_GROUPS : ""
    CLASS_GROUPS ||--o{ CLASS_GROUP_SESSION_DAYS : ""
    CLASS_GROUPS ||--o{ STUDENTS : ""
    GUARDIANS ||--o{ STUDENTS : ""
    GUARDIANS ||--o{ GUARDIAN_PHONES : ""
    STUDENTS ||--o{ PAYMENT_RECORDS : ""
    TENANTS ||--o{ BILLING_RECORDS : ""
    CLASS_GROUPS ||--o{ ATTENDANCE_SESSIONS : ""
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : ""
    STUDENTS ||--o{ ATTENDANCE_RECORDS : ""
    STUDENTS ||--o{ SMS_REQUESTS : ""
    SMS_REQUESTS ||--o{ SMS_ATTEMPTS : ""
    CLASS_GROUPS ||--o{ ASSESSMENT_CATEGORIES : ""
    ASSESSMENT_CATEGORIES ||--o{ ASSESSMENTS : ""
    ASSESSMENTS ||--o{ ASSESSMENT_RESULTS : ""
    STUDENTS ||--o{ NOTES : ""
```

!!! note "Payments و Billing منفصلان تمامًا"
    `payment_records` (ولي الأمر → المدرس) و`billing_records` (المدرس → المنصة) **مفيش بينهم أي FK**.
    الفصل مقصود عشان محدش يحسب «طالب مسدد» على إنه «مدرس مفعّل».

## 4. العلاقات Polymorphic (بدون FK حقيقي)

| العمود | القيم | السبب |
|---|---|---|
| `audit_logs.entity_id` + `entity_type` | 14 نوع كيان | FK مباشر كان هيحتاج 14 عمود nullable |
| `sms_requests.source_id` + `source_type` | `ATTENDANCE_SESSION` / `PAYMENT_REMINDER_MANUAL` / `GENERAL_ANNOUNCEMENT_MANUAL` | فيه مصادر مش جدول أصلًا (رسالة يدوية) |

## 5. قواعد مش في قاعدة البيانات (Service Layer)

بعض القواعد لا تُفرض بـConstraint بل في الكود، وده مقصود (تحتاج سياق):

| القاعدة | المكان |
|---|---|
| لا أرشفة ولي أمر له طالب نشط | `GuardiansService.archive` |
| لا إضافة/نقل طالب لمجموعة مؤرشفة | `StudentsService.assertGroupAssignable` |
| جلسة حضور واحدة لكل مجموعة/يوم | `AttendanceService.openSession` + قيد UNIQUE |
| منع حضور غير المسدد (حسب الإعداد) | `AttendanceService.mark` |
| إلغاء SMS عند Reopen | `AttendanceService.reopen` + `SmsService.cancelPendingForSource` |
| نافذة تعديل الحضور | `AttendanceService.reopen` |
| رقم أساسي واحد لكل ولي أمر | `GuardiansService.addPhone/setPrimaryPhone` |

## 6. الهجرات (Migrations)

```bash
npm run db:migrate        # تطوير: ينشئ migration جديدة ويطبقها
npm run db:reset          # تصفير كامل + إعادة البناء (تطوير فقط!)
npx prisma migrate deploy # إنتاج: تطبيق الموجود فقط
```

- أول migration: `prisma/migrations/*_init` — تنشئ الـ21 جدول + الـEnums + الـindexes.
- **قاعدة ذهبية:** أي تعديل schema لازم يبقى migration جديدة، ممنوع `db push` في الإنتاج.

## 7. النسخ الاحتياطي

```bash
docker compose exec db pg_dump -U saas student_saas > backup-$(date +%F).sql
docker compose exec -T db psql -U saas student_saas < backup-2026-12-25.sql
```

تفاصيل الجدولة والاستعادة في [النشر](deployment.md).
