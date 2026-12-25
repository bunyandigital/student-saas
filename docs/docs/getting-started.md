# البدء السريع

الهدف من الصفحة دي: تشغيل النظام كامل على جهازك في أقل من ١٠ دقايق، ثم الدخول بحساب تجريبي.

## 1. المتطلبات

| الأداة | الإصدار | ملاحظة |
|---|---|---|
| Node.js | 20 أو أحدث | المشروع متجرب على 22 |
| npm | 10+ | مرفق مع Node |
| PostgreSQL | 16+ | أو Docker (أسهل) |
| Docker + Docker Compose | اختياري | الطريقة الموصى بها |

## 2. الطريقة الأولى (Docker — الموصى بها)

```bash
git clone https://github.com/bunyandigital/student-saas.git
cd student-saas
cp .env.example .env
docker compose up -d
```

بعد ما يخلص أول تشغيل:

```bash
docker compose exec api npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
docker compose exec api npx ts-node prisma/seed.ts
```

- الواجهة: http://localhost:5173
- الـAPI: http://localhost:3000/api/v1
- Swagger: http://localhost:3000/docs

## 3. الطريقة الثانية (بدون Docker)

لو مش عندك Docker، فيه سكربت بيشغّل PostgreSQL مدمج (embedded) بدون تثبيت:

```bash
npm install
npm run dev:db          # يشغّل PostgreSQL محلي على 5432 ويخلي البيانات في ./.pgdata
```

في تيرمنال تاني:

```bash
cp .env.example .env
npm run db:migrate      # ينشئ الجداول (21 جدول)
npm run db:seed         # حسابات تجريبية
npm run dev:api         # الـAPI على 3000
npm run dev:web         # الواجهة على 5173
```

أو الأمر الواحد:

```bash
npm run dev             # يشغّل db + api + web مع بعض
```

## 4. الحسابات التجريبية

| الحساب | البريد | كلمة المرور |
|---|---|---|
| مدرس (سنتر تجريبي) | `demo@student-saas.local` | `Demo@12345` |
| إدارة المنصة | `admin@student-saas.local` | `Admin@12345` |

لوحة الإدارة على مسار منفصل: `/admin/login`.

## 5. تأكد إن كل حاجة تمام

```bash
curl http://localhost:3000/api/v1/health
# {"status":"ok","database":"up",...}

npm test              # اختبارات الوحدة
npm run test:e2e      # اختبارات التكامل (تحتاج قاعدة بيانات شغالة)
```

## 6. متغيرات البيئة المهمة

| المتغير | الافتراضي | الشرح |
|---|---|---|
| `DATABASE_URL` | `postgresql://saas:saas@localhost:5432/student_saas` | اتصال PostgreSQL |
| `API_PORT` | `3000` | بورت الـAPI |
| `API_PREFIX` | `api/v1` | بادئة المسارات |
| `JWT_SECRET` | — | **لازم تغيّره في الإنتاج** (64 حرف عشوائي) |
| `JWT_SUPER_SECRET` | — | مفتاح منفصل تمامًا لحسابات إدارة المنصة |
| `JWT_EXPIRES_IN` | `7d` | مدة صلاحية توكن المدرس |
| `DEFAULT_TIMEZONE` | `Africa/Cairo` | كل الحسابات الزمنية بتوقيت القاهرة |
| `TRIAL_DAYS` | `7` | مدة التجربة |
| `PRICE_PER_ACTIVE_STUDENT` | `1` | سعر المنصة للطالب النشط شهريًا |
| `SMS_PROVIDER` | `console` | `console` \| `http` |
| `SMS_HTTP_URL` / `SMS_HTTP_TOKEN` / `SMS_HTTP_SENDER` | — | إعدادات مزوّد SMS عند استخدام `http` |
| `SMS_WORKER_ENABLED` | `true` | تشغيل/إيقاف الـWorker |
| `SMS_WORKER_INTERVAL_MS` | `15000` | كل قد إيه يفحص قائمة الانتظار |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | — | تُستخدم في `seed` فقط |

!!! warning "قبل الإنتاج"
    غيّر `JWT_SECRET` و`JWT_SUPER_SECRET` و`SUPER_ADMIN_PASSWORD`، واضبط `CORS_ORIGINS` على دومين الواجهة فقط.
    اقرأ [النشر للإنتاج](deployment.md).

## 7. أول ١٠ دقايق جوه النظام

1. سجّل حساب جديد من `/register` (اسم السنتر + بريدك + كلمة مرور).
2. من **المجموعات**: أضف مجموعة (اسم + سعر شهري + أيام الحصص).
3. من **الطلاب**: أضف طالب مع اسم ولي الأمر ورقمه.
4. من **المدفوعات**: اضغط «تسجيل دفع» للطالب.
5. من **الحضور**: افتح حضور المجموعة → سجّل الحضور → «اعتماد الحضور» → شوف الرسائل في **الرسائل**.
6. من **التقييمات**: أضف فئة (مثال: تقييم يومي من 10) → أضف تقييم → سجّل الدرجات.
7. من **الرئيسية**: شوف الملخص والسجل الزمني لكل طالب.
