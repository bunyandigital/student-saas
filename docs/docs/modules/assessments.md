# التقييمات والملاحظات

## 1. الفكرة التنافسية

كل مدرس يبني **نظام التقييم بتاعه** لكل مجموعة، بدل نظام درجات مفروض عليه:

```text
AssessmentCategory (فئة: اسم + درجة نهائية + لون + تدخل في الإحصائيات؟)
  └── Assessment (تقييم: "حصة 1"، "امتحان الشهر")
        └── AssessmentResult (درجة الطالب)
```

مثال: فئة «تقييم يومي» من 10، وفئة «امتحان» من 30، وفئة «واجب» من 5 — كلها بتتحسب بنسبة مئوية مستقلة.

## 2. القواعد

| القاعدة | السلوك |
|---|---|
| الفئة/التقييم/النتيجة | Soft Delete فقط (أرشفة) — حماية للسجل التاريخي |
| الدرجة أكبر من الدرجة النهائية | **400** برسالة فيها الحد الأقصى |
| طالب من مجموعة تانية | **400** «الطالب مش في مجموعة فئة التقييم» |
| فئة مؤرشفة | إضافة تقييم ليها → **400** |
| النتيجة | upsert على `(assessment_id, student_id)` — تعديل الدرجة مش تكرار |
| الملاحظات | لا أرشفة (PRD ما طلبهاش) |

## 3. الإحصائيات (تجميع بسيط فقط)

`GET /students/:id/assessment-stats`:

```json
{
  "categories": [
    { "categoryName": "تقييم يومي", "maxScore": 10, "count": 3, "average": 8.33, "percentage": 83.3 }
  ],
  "recent": [ { "assessment": "حصة 1", "category": "تقييم يومي", "score": "9", "maxScore": "10" } ],
  "totalResults": 3
}
```

- المتوسط **تراكمي منذ انضمام الطالب** (قرار PRD) — مفيش تقسيم لفترات.
- الفئات اللي `includeInStatistics = false` بتستثنى من المتوسطات لكن تفضل في السجل.

**مستبعد صراحة**: Ranking، مقارنة بمتوسط المجموعة، تحليل تنبؤي، AI.

## 4. الـEndpoints

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET/POST | `/assessment-categories` | قائمة/إضافة فئة |
| PATCH | `/assessment-categories/:id` | تعديل فئة |
| POST | `/assessment-categories/:id/archive` أو `/restore` | أرشفة/استرجاع |
| GET/POST | `/assessments` | قائمة/إضافة تقييم |
| PATCH | `/assessments/:id` | تعديل |
| POST | `/assessments/:id/archive` أو `/restore` | أرشفة/استرجاع |
| GET | `/assessments/:id/results` | درجات التقييم |
| POST | `/assessments/:id/results` | حفظ درجات (دفعة واحدة) |
| GET | `/students/:id/assessment-stats` | إحصائيات الطالب |
| GET/POST | `/students/:id/notes` | ملاحظات الطالب |
| PATCH | `/notes/:id` | تعديل ملاحظة |

## 5. السجل الزمني للطالب

`GET /reports/students/:id/timeline` بيجمع كل حاجة في خط زمني واحد:

- حضور (حاضر/غائب/متأخر + المجموعة)
- درجات (التقييم + الفئة + الدرجة)
- ملاحظات (النص + الكاتب)
- مدفوعات (المبلغ + التاريخ)

## 6. الملفات

`modules/assessments/*` · `modules/notes/*`
