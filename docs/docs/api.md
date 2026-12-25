# مرجع الـAPI

## 1. الأساسيات

| البند | القيمة |
|---|---|
| Base URL | `http://localhost:3000/api/v1` |
| Swagger UI | `http://localhost:3000/docs` |
| المصادقة | `Authorization: Bearer <accessToken>` |
| صيغة البيانات | JSON (UTF-8) |
| التوقيت | ISO-8601 UTC؛ الحسابات المنطقية بتوقيت القاهرة |

## 2. شكل الخطأ الموحّد

```json
{ "statusCode": 409, "message": "المجموعة مؤرشفة: لا يمكن إضافة أو نقل طلاب إليها", "code": "DUPLICATE" }
```

| الكود | HTTP | المعنى |
|---|---|---|
| `SUBSCRIPTION_RESTRICTED` | 403 | الاشتراك موقوف/مؤرشف |
| `UNPAID_CANNOT_BE_PRESENT` | 409 | ممنوع تسجيل حاضر لطالب غير مسدد |
| `OFF_SCHEDULE` | 409 | اليوم مش من أيام المجموعة |
| `EDIT_WINDOW_CLOSED` | 409 | انتهت نافذة تعديل الحضور |
| `UNMARKED_STUDENTS` | 409 | فيه طلاب مش مسجلين قبل الاعتماد |
| `DUPLICATE` | 409 | خرق قيد فريد |
| `NOT_FOUND` | 404 | السجل مش موجود (أو مش بتاع الـtenant) |

## 3. جدول الـEndpoints

### المصادقة

| الطريقة | المسار | الوصف |
|---|---|---|
| POST | `/auth/register` | تسجيل حساب جديد (Tenant + Owner) |
| POST | `/auth/login` | دخول المدرس |
| POST | `/auth/super/login` | دخول إدارة المنصة |
| GET | `/auth/me` | الجلسة + الإعدادات + حالة الاشتراك |
| POST | `/auth/change-password` | تغيير كلمة المرور |

### الحساب والإعدادات

| الطريقة | المسار | الوصف |
|---|---|---|
| GET/PATCH | `/tenants/settings` | إعدادات التشغيل |
| GET | `/tenants/subscription` | حالة الاشتراك الكاملة |

### الطلاب وأولياء الأمور والمجموعات

| الطريقة | المسار |
|---|---|
| GET/POST | `/students` |
| GET/PATCH | `/students/:id` |
| POST | `/students/:id/archive` و`/students/:id/restore` |
| GET/POST | `/guardians` |
| GET/PATCH | `/guardians/:id` |
| POST | `/guardians/:id/archive` و`/guardians/:id/restore` |
| POST | `/guardians/:id/phones` |
| POST | `/guardians/:id/phones/:phoneId/primary` و`/archive` |
| GET/POST | `/class-groups` |
| GET/PATCH | `/class-groups/:id` |
| POST | `/class-groups/:id/archive` و`/restore` |

### المدفوعات والفوترة

| الطريقة | المسار |
|---|---|
| GET | `/payments/students?status=` |
| GET | `/payments/summary` |
| GET | `/payments/students/:id/history` |
| POST | `/payments` |
| GET | `/billing/overview` |
| GET | `/billing/records` |

### الحضور

| الطريقة | المسار |
|---|---|
| GET | `/attendance/today` |
| GET | `/attendance/sessions` |
| POST | `/attendance/sessions` |
| GET | `/attendance/sessions/:id` |
| POST | `/attendance/sessions/:id/mark` |
| POST | `/attendance/sessions/:id/finalize` |
| POST | `/attendance/sessions/:id/reopen` |
| GET | `/attendance/students/:id/stats` |

### الرسائل

| الطريقة | المسار |
|---|---|
| GET/PATCH | `/sms/settings` |
| GET | `/sms/stats` و`/sms/requests` |
| POST | `/sms/requests` و`/sms/from-session` |
| POST | `/sms/requests/:id/retry` و`/cancel` |
| POST | `/sms/worker/run` |

### التقييمات والملاحظات والتقارير

| الطريقة | المسار |
|---|---|
| GET/POST | `/assessment-categories` |
| PATCH | `/assessment-categories/:id` |
| POST | `/assessment-categories/:id/archive` و`/restore` |
| GET/POST | `/assessments` |
| PATCH | `/assessments/:id` |
| POST | `/assessments/:id/archive` و`/restore` |
| GET/POST | `/assessments/:id/results` |
| GET | `/students/:id/assessment-stats` |
| GET/POST | `/students/:id/notes` |
| PATCH | `/notes/:id` |
| GET | `/reports/dashboard` و`/reports/attendance` و`/reports/payments` |
| GET | `/reports/students/:id/timeline` |
| GET | `/audit-logs` |

### إدارة المنصة (توكن مختلف)

| الطريقة | المسار |
|---|---|
| GET | `/super-admin/tenants` و`/super-admin/stats` |
| POST | `/super-admin/billing/run` |
| POST | `/super-admin/billing/:id/confirm` |
| POST | `/super-admin/tenants/:id/status` |

### الصحة

| الطريقة | المسار |
|---|---|
| GET | `/health` (بدون توكن) |

## 4. مثال كامل بالـcurl

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"tenantName":"سنتر النور","email":"t@example.com","password":"StrongPass123"}'

TOKEN="eyJ..."

curl -X POST http://localhost:3000/api/v1/class-groups \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"الثالث الثانوي","defaultMonthlyPrice":350,"sessionDays":["SATURDAY"]}'

curl -X POST http://localhost:3000/api/v1/attendance/sessions \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"classGroupId":"<uuid>","confirmOffSchedule":true}'
```

## 5. الترقيم

كل القوائم بترجّع:

```json
{ "items": [], "total": 0, "page": 1, "limit": 20, "totalPages": 1 }
```

`page` افتراضي 1، `limit` افتراضي 20–50 حسب الـendpoint وأقصى 100.
