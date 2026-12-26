# حل المشاكل

## 1. المشاكل الشائعة أثناء التطوير

### `Can't reach database server at localhost:5432`

- اتأكد إن القاعدة شغالة: `npm run dev:db` (أو `docker compose up -d db`).
- لو بتستخدم Docker: `docker compose ps` — لازم `db` تبقى `healthy`.
- اتأكد إن `DATABASE_URL` في `.env` صح وبيستخدم نفس البورت.

### `Environment variable not found: DATABASE_URL`

Prisma بيقرأ `.env` من **جذر `apps/api`** أو من مكان تشغيل الأمر. الحل:

```bash
cp .env.example .env          # في جذر المشروع
cp .env.example apps/api/.env # نسخة داخل apps/api
```

### `Cannot find module '@prisma/client'` أو أنواع ناقصة

```bash
npm run db:generate    # prisma generate
```

بعد أي تعديل على `schema.prisma` لازم `generate` تاني.

### `EADDRINUSE: address already in use :::3000`

```bash
lsof -i :3000          # أو: ss -lptn 'sport = :3000'
kill -9 <PID>
```

### الواجهة بتفتح لكن كل الطلبات فاشلة (CORS)

- `CORS_ORIGINS` في `.env` لازم تحتوي عنوان الواجهة بالظبط (`http://localhost:5173`).
- `VITE_API_URL` لازم يشاور على الـAPI (`http://localhost:3000/api/v1`).

### `429` «محاولات كثيرة في وقت قصير» (`RATE_LIMITED`)

- الحدود: تسجيل 5/ساعة لكل IP، دخول 10/15 دقيقة لكل IP + بريد، دخول إدارة 5/15 دقيقة.
- الرد فيه `retryAfterSeconds` — استنى المدة دي أو غيّر IP في التطوير.
- في التطوير لو علّقت بسبب محاولات كتير: أعد تشغيل الـAPI (العدّاد في الذاكرة).

### `401` بعد تسجيل الدخول

- التوكن في `localStorage` تحت المفتاح `student-saas-token`.
- لو `JWT_SECRET` اتغير، كل التوكنات القديمة بتبقى غير صالحة — سجّل دخول تاني.

## 2. مشاكل منطقية

### «الجلسة معتمدة. لازم Reopen قبل التعديل» (409)

ده سلوك مقصود. اعتماد الحضور بيقفل التعديل. اضغط **إعادة فتح** في شاشة الجلسة (خلال نافذة التعديل).

### «انتهت نافذة التعديل» (409 · `EDIT_WINDOW_CLOSED`)

النافذة = `attendanceEditWindowDays` من وقت الاعتماد. لو محتاج تعديل أقدم:

- من الإعدادات: كبّر النافذة (يسري على الجلسات الجديدة فقط لأن الحساب من وقت الاعتماد).
- أو غيّر الحالة من لوحة الإدارة (للحالات الاستثنائية).

### «الاشتراك موقوف مؤقتًا» (403 · `SUBSCRIPTION_RESTRICTED`)

الحالة `RESTRICTED`: قراءة مسموحة، كتابة ورسائل ممنوعة. الحل: سداد اشتراك المنصة وتأكيده من `/admin`.

### الرسائل واقفة على `PENDING`

1. اتأكد إن الـWorker شغال: `SMS_WORKER_ENABLED=true`.
2. جرّب تشغيله يدويًا: `POST /sms/worker/run`.
3. لو لسه: شوف لوج الـAPI — لو المزوّد بيرجع خطأ، الرسالة بتفضل `PENDING` لحد 3 محاولات ثم `FAILED`.

### رسائل `NO_RECIPIENT`

ولي الأمر مالوش رقم هاتف. أضف رقم من صفحة ولي الأمر ثم أعد الإرسال من سجل الرسائل.
**ملاحظة:** `NO_RECIPIENT` مش فشل — مش بيأثر على اعتماد الحضور.

### وضع التجربة (TEST) والرسائل بتظهر «مرسلة» بدون وصول

ده مقصود: `sms_mode = TEST` بيحاكي الإرسال. فعّل `REAL` من الإعدادات بعد ضبط المزوّد.

### الواجهة بتفتح في الإنتاج لكن كل الطلبات مرفوضة (CORS)

- `CORS_ORIGINS` لازم يكون فيه دومين الواجهة بالظبط. لو فاضي و`NODE_ENV=production`، الـAPI بيرفض كل الأصول بقصد (D-26)
  وبيطبع تحذير في اللوج: `CORS_ORIGINS is empty in production`.
- بعد تعديل `.env` لازم إعادة تشغيل الحاوية: `docker compose -f docker-compose.prod.yml up -d api`.

## 3. مشاكل النشر

### الحاوية `api` بتعمل restart متكرر

```bash
docker compose -f docker-compose.prod.yml logs api --tail 100
```

أشهر سببين: `DATABASE_URL` غلط، أو `prisma migrate deploy` ما اشتغلتش.

### `502 Bad Gateway`

الـAPI مش شغال أو على بورت مختلف. اتأكد:

```bash
docker compose -f docker-compose.prod.yml ps
curl -f http://localhost:80/api/v1/health
```

### الشهادة مش بتتصدر

- الـDNS لازم يكون منتشر: `dig app.your-domain.com`.
- البورت 80 لازم يكون مفتوح ومش مستخدم بحاجة تانية.
- مع Caddy: `journalctl -u caddy -n 50`.

## 4. الطوارئ

| الموقف | الإجراء |
|---|---|
| قاعدة بيانات تالفة | استعادة آخر نسخة احتياطية (خطوات في [النشر](deployment.md) قسم 7) |
| تسريب توكن مدرس | غيّر `JWT_SECRET` (يبطل كل التوكنات) — كل المدرسين يسجلوا دخول تاني |
| تسريب جلسة إدارة | غيّر `JWT_SUPER_SECRET` + كلمة مرور السوبر أدمن |
| إرسال رسائل بالغلط | أوقف `SMS_WORKER_ENABLED=false` فورًا، ثم ألغِ الطلبات المعلقة |
| حساب مدرس مسيء | من `/admin`: غيّر الحالة إلى `RESTRICTED` أو `ARCHIVED` |

## 5. الحصول على مساعدة

- اللوج الكامل: `docker compose -f docker-compose.prod.yml logs api --tail 200`
- حالة النظام: `GET /api/v1/health`
- Swagger للتجربة المباشرة: `https://app.your-domain.com/docs`
