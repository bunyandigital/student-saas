# الحضور

ده أهم موديول في النظام: هو اللي بيحوّل الدفتر الورقي لنظام، وهو اللي بيطلق رسائل الغياب.

## 1. دورة حياة الجلسة

```mermaid
stateDiagram-v2
    [*] --> DRAFT: فتح جلسة (أو إرجاع الموجودة)
    DRAFT --> DRAFT: تسجيل/تغيير حالة طالب (حفظ فوري)
    DRAFT --> FINALIZED: اعتماد (ملخص + رسائل SMS + Audit)
    FINALIZED --> DRAFT: Reopen (خلال نافذة التعديل + سبب)
    FINALIZED --> FINALIZED: إرسال رسائل يدوية
```

### Draft
- كل ضغطة على «حاضر/غائب/متأخر» بتتحفظ **فورًا** في القاعدة (`attendance_records` upsert).
- **صفر آثار جانبية**: لا رسائل، لا تغيير في أي حاجة تانية. لو النت قطع، البيانات اللي اتسجلت موجودة.

### Finalize
1. يتحقق إن كل طلاب المجموعة النشطين مسجلين — لو فيه ناقص: **409** بقائمة الأسماء، إلا لو الطلب فيه `markMissingAsAbsent: true`.
2. يحوّل الجلسة `FINALIZED` ويحفظ `finalized_at` + `finalized_by_user_id`.
3. ينشئ طلبات SMS للغائبين (لو وضع الغياب = تلقائي) وللمتأخرين (لو وضع التأخير = تلقائي).
4. يسجّل `FINALIZED` في Audit مع الملخص وعدد الرسائل.

### Reopen
- مسموح فقط خلال **نافذة التعديل** (`attendanceEditWindowDays` من وقت الاعتماد، افتراضي 3 أيام، و`0` = مقفول).
- بعد انتهاء النافذة: **409** بكود `EDIT_WINDOW_CLOSED`.
- بيلغي كل طلبات SMS **المعلقة** لنفس الجلسة (المرسلة فعلًا لا تُلمس)، ويسجّل `REOPENED` مع السبب.

## 2. منع التكرار

قيد `UNIQUE (class_group_id, session_date)` في القاعدة + منطق `openSession`:
محاولة فتح جلسة لنفس المجموعة/اليوم ترجّع **الجلسة الموجودة** (مسودة أو معتمدة) بدل إنشاء واحدة جديدة.

## 3. الحضور خارج الجدول

لو اليوم مش من أيام حصص المجموعة، `openSession` يرجّع **409** بكود `OFF_SCHEDULE`.
الواجهة بتسأل المدرس، ولو أكّد تبعت `confirmOffSchedule: true` ويتم التسجيل مع تسجيل `offSchedule: true` في Audit.

## 4. الطالب غير المسدد

لو الإعداد `blockAttendanceForUnpaidStudents = true`:

- الطالب **يظهر** في الشاشة (مش بيختفي).
- يقدر يتسجل `ABSENT` فقط؛ `PRESENT` ترجع **409** بكود `UNPAID_CANNOT_BE_PRESENT`.
- الحالة بترجع كـ`blockedToPresent` في بيانات الشاشة، فالواجهة بتعطّل الزر.

## 5. الـEndpoints

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET | `/attendance/today?date=` | مجموعات اليوم + حالة جلستها |
| GET | `/attendance/sessions?date=&from=&to=&classGroupId=` | قائمة الجلسات مع ملخص |
| POST | `/attendance/sessions` | فتح/إرجاع جلسة |
| GET | `/attendance/sessions/:id` | شاشة الحضور كاملة (طلاب + حالات + سداد + نافذة التعديل) |
| POST | `/attendance/sessions/:id/mark` | تسجيل حالة طالب |
| POST | `/attendance/sessions/:id/finalize` | اعتماد |
| POST | `/attendance/sessions/:id/reopen` | إعادة فتح |
| GET | `/attendance/students/:id/stats` | حاضر/غائب/متأخر للطالب |

## 6. شكل بيانات شاشة الحضور

```json
{
  "id": "...", "sessionDate": "2026-12-25", "status": "DRAFT",
  "classGroup": { "id": "...", "name": "الثالث الثانوي", "sessionDays": ["SATURDAY"] },
  "editWindowEndsAt": null,
  "canReopen": false,
  "students": [
    { "id": "...", "fullName": "يوسف أحمد", "paid": true, "status": "PRESENT", "blockedToPresent": false }
  ],
  "summary": { "present": 1, "absent": 0, "late": 0, "total": 1 }
}
```

## 7. Audit

كل تغيير حالة طالب يُسجَّل `STATUS_CHANGED` بالقيمة القديمة والجديدة (بدون تكرار لو نفس الحالة اتضغطت تاني).
والاعتماد/إعادة الفتح بيتسجلوا `FINALIZED`/`REOPENED` مع الملخص والسبب.

## 8. الملفات

`modules/attendance/attendance.service.ts` (المنطق كله) · `attendance.controller.ts` · `dto/attendance.dto.ts`
