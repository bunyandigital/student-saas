# نظام الرسائل (SMS Engine)

## 1. القاعدة الأساسية

**مفيش رسالة بتتبعت من داخل الطلب (Request) أبدًا.** الطلب بينشئ `sms_request` بحالة `PENDING`،
و`SmsWorker` منفصل هو اللي بيبعت.

```mermaid
flowchart LR
    A[Finalize أو إرسال يدوي] --> B[sms_requests PENDING]
    B --> C{SmsWorker كل 15 ثانية}
    C --> D[مزوّد SMS]
    D -->|نجاح| E[SENT + sms_attempts]
    D -->|فشل| F{محاولات أقل من 3؟}
    F -->|أيوه| B
    F -->|لأ| G[FAILED]
```

## 2. إعدادات كل نوع رسالة

| النوع | الخيارات | الافتراضي |
|---|---|---|
| الغياب (ABSENCE) | Off / Manual / Automatic | **Automatic** |
| التأخير (LATE) | Off / Manual / Automatic | Manual |
| تذكير السداد (PAYMENT_REMINDER) | Off / Manual | Manual |
| إعلان عام (GENERAL_ANNOUNCEMENT) | Manual | Manual |

- `AUTOMATIC`: يُنشأ الطلب تلقائيًا عند اعتماد الحضور.
- `MANUAL`: المدرس يضغط «إرسال رسائل الغياب» من شاشة الجلسة أو شاشة الرسائل.
- `OFF`: مفيش طلبات خالص.

## 3. الوضع التجريبي (Test Mode)

`tenant_settings.sms_mode`:

- `TEST` (افتراضي): الرسالة بتتسجل `SENT` بمزوّد `test` بدون أي إرسال حقيقي، وكل صف عليه `is_test_mode = true`.
- `REAL`: يتبعت فعليًا عبر المزوّد المضبوط.

الفايدة: المدرس يجرّب الدورة كاملة (اعتماد → رسائل) قبل ما يفعّل الإرسال الحقيقي.

## 4. Idempotency ومنع التكرار

قيد فريد: `UNIQUE (source_type, source_id, student_id, message_type)`.

| السيناريو | السلوك |
|---|---|
| اعتماد الجلسة مرتين (بعد Reopen) | نفس الصف بيتحدّث، مش بيتكرر |
| الرسالة اتبعتت فعلًا | ما بتتبعتش تاني |
| الطالب اتصحح من غايب لحاضر | الطلب المعلق بيتلغي |
| رسالة إعلان عام | `source_id` = معرّف دفعة جديد، فكل إعلان مستقل |

## 5. حالات الرسالة

| الحالة | المعنى |
|---|---|
| `PENDING` | في الانتظار |
| `SENT` | اتبعتت (أو محاكاة في وضع التجربة) |
| `FAILED` | فشلت بعد استنفاد المحاولات (3 افتراضيًا) |
| `NO_RECIPIENT` | ولي الأمر مالوش رقم — **مش فشل إرسال** |
| `CANCELLED` | اتلغت (Reopen أو إلغاء يدوي) |

## 6. المزوّدون (Adapter Pattern)

```ts
interface SmsProvider {
  name: string;
  send(phone: string, body: string): Promise<SmsSendResult>;
}
```

| المزوّد | متى يُستخدم |
|---|---|
| `TestSmsProvider` | لما الرسالة تكون `is_test_mode` |
| `ConsoleSmsProvider` | الافتراضي في التطوير (بيسجل الرسالة في اللوج) |
| `HttpSmsProvider` | مزوّد حقيقي عبر HTTP: `SMS_PROVIDER=http` + `SMS_HTTP_URL` + `SMS_HTTP_TOKEN` + `SMS_HTTP_SENDER` |

الـ`HttpSmsProvider` بيبعت `{ to, message, sender }` وبيعتبر أي 2xx نجاح — يعني أي بوابة مصرية
تشتغل بتغيير إعدادات فقط، بدون تعديل كود.

## 7. نصوص الرسائل

| النوع | القالب |
|---|---|
| غياب | `حضرتك، {الطالب} غاب النهاردة {التاريخ} عن حصة {المجموعة}. — {السنتر}` |
| تأخير | `حضرتك، {الطالب} وصل متأخر النهاردة {التاريخ} عن حصة {المجموعة}. — {السنتر}` |
| تذكير سداد | `تذكير: اشتراك {الطالب} لشهر {الشهر} لسه غير مسدد. — {السنتر}` |
| إعلان | نص المدرس + `— {السنتر}` |

القوالب في `modules/sms/templates.ts` — تعديل النص في مكان واحد.

## 8. الـEndpoints

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET | `/sms/settings` | إعدادات الأنواع الأربعة |
| PATCH | `/sms/settings` | تغيير وضع نوع |
| GET | `/sms/stats` | عدد الرسائل بكل حالة |
| GET | `/sms/requests?status=&messageType=` | سجل الرسائل مع المحاولات |
| POST | `/sms/requests` | إرسال يدوي (تذكير سداد / إعلان) |
| POST | `/sms/from-session` | إرسال رسائل الغياب/التأخير لجلسة معتمدة |
| POST | `/sms/requests/:id/retry` | إعادة إرسال فاشلة |
| POST | `/sms/requests/:id/cancel` | إلغاء معلقة |
| POST | `/sms/worker/run` | تشغيل دورة معالجة فورًا (للتشخيص والاختبار) |

## 9. التوسع لاحقًا

التبديل لـBullMQ/Redis = تعديل `sms/worker/sms.worker.ts` فقط. `SmsService.processPending` هو الواجهة الثابتة.
