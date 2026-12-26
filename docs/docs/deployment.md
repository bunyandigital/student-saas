# النشر للإنتاج

> الهدف: نظام شغال على سيرفر حقيقي بدومين وHTTPS، مع نسخ احتياطي واستعادة مجربة.
> النشر الفعلي مش ضمن نطاق التسليم (مفيش سيرفر مدفوع)، لكن كل الخطوات هنا جاهزة للتنفيذ حرفيًا.

## 1. متطلبات السيرفر

| البند | الحد الأدنى | الموصى به |
|---|---|---|
| المعالج | 2 vCPU | 4 vCPU |
| الذاكرة | 2 GB | 4 GB |
| القرص | 40 GB SSD | 80 GB SSD |
| نظام التشغيل | Ubuntu 22.04/24.04 LTS | Ubuntu 24.04 LTS |
| Docker | 24+ | أحدث |
| الشبكة | IP عام + دومين | + شهادة TLS تلقائية |

هذا الحجم يكفي **10–50 مدرس** بسهولة (كل مدرس بياناته صغيرة: مئات الطلاب وسجلات حضور سنوية).

## 2. تجهيز السيرفر

```bash
ssh root@YOUR_SERVER_IP
apt update && apt upgrade -y
apt install -y docker.io docker-compose-plugin git ufw fail2ban
systemctl enable --now docker

ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable

adduser deploy && usermod -aG docker deploy
su - deploy
```

## 3. الكود والإعداد

```bash
git clone https://github.com/bunyandigital/student-saas.git
cd student-saas
cp .env.example .env
nano .env
```

**قيم لازم تتغير قبل الإنتاج:**

```env
NODE_ENV=production
POSTGRES_USER=saas
POSTGRES_PASSWORD=<كلمة-مرور-قوية-عشوائية>
POSTGRES_DB=student_saas
DATABASE_URL=postgresql://saas:<نفس-كلمة-المرور>@db:5432/student_saas?schema=public

JWT_SECRET=<64-حرف-عشوائي>
JWT_SUPER_SECRET=<64-حرف-عشوائي-مختلف>
JWT_EXPIRES_IN=7d
JWT_SUPER_EXPIRES_IN=1d

CORS_ORIGINS=https://app.your-domain.com   # مطلوب في الإنتاج — لو فاضي الـAPI يرفض كل الأصول (D-26)
VITE_API_URL=https://app.your-domain.com/api/v1

DEFAULT_TIMEZONE=Africa/Cairo
TRIAL_DAYS=7
PRICE_PER_ACTIVE_STUDENT=1

SMS_PROVIDER=http
SMS_HTTP_URL=https://gateway-provider.example/send
SMS_HTTP_TOKEN=<توكن-المزود>
SMS_HTTP_SENDER=YourCenter

SUPER_ADMIN_EMAIL=admin@your-domain.com
SUPER_ADMIN_PASSWORD=<كلمة-مرور-قوية>
```

توليد أسرار عشوائية:

```bash
openssl rand -hex 32
```

## 4. التشغيل

```bash
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec api npx prisma migrate deploy --schema prisma/schema.prisma
docker compose -f docker-compose.prod.yml exec api npx ts-node prisma/seed.ts
```

!!! warning "غيّر كلمة مرور السوبر أدمن بعد أول دخول"
    `seed` بيستخدم `SUPER_ADMIN_PASSWORD` من `.env`. بعد أول دخول، غيّرها.

## 5. الدومين وHTTPS

### الخيار الأسهل: Caddy (شهادة تلقائية)

```bash
apt install -y caddy
```

`/etc/caddy/Caddyfile`:

```caddy
app.your-domain.com {
    encode gzip
    reverse_proxy localhost:80
}
```

```bash
systemctl reload caddy
```

Caddy بيجيب شهادة Let's Encrypt تلقائيًا ويجددها.

### الخيار اليدوي: Nginx + Certbot

```bash
apt install -y nginx certbot python3-certbot-nginx
```

```nginx
server {
    listen 80;
    server_name app.your-domain.com;
    client_max_body_size 10m;
    location / {
        proxy_pass http://127.0.0.1:80;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
certbot --nginx -d app.your-domain.com
```

## 6. DNS

| النوع | الاسم | القيمة |
|---|---|---|
| A | `app` | IP السيرفر |
| A | `www` (اختياري) | IP السيرفر |

انتظر انتشار الـDNS (5–30 دقيقة) قبل إصدار الشهادة.

## 7. النسخ الاحتياطي

### نسخة يومية (سكربت + cron)

`/home/deploy/backup.sh`:

```bash
#!/bin/bash
set -e
DATE=$(date +%F-%H%M)
DIR=/home/deploy/backups
mkdir -p "$DIR"
cd /home/deploy/student-saas
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$DIR/db-$DATE.sql.gz"
find "$DIR" -name 'db-*.sql.gz' -mtime +14 -delete
echo "backup done: $DIR/db-$DATE.sql.gz"
```

```bash
chmod +x /home/deploy/backup.sh
crontab -e
# كل يوم 3 صباحًا
0 3 * * * /home/deploy/backup.sh >> /home/deploy/backup.log 2>&1
```

### نسخة خارج السيرفر

```bash
scp deploy@YOUR_SERVER:/home/deploy/backups/db-*.sql.gz ./
```

القاعدة: **نسخة على نفس السيرفر مش نسخة** — لازم نسخة على تخزين خارجي (S3 / Backblaze / Drive).

### استعادة (جرّبها فعليًا قبل ما تحتاجها)

```bash
gunzip -c db-2026-12-25-0300.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T db psql -U saas -d student_saas
```

## 8. الترقية (Deploy جديد)

```bash
cd /home/deploy/student-saas
./backup.sh
git pull
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml exec api npx prisma migrate deploy --schema prisma/schema.prisma
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
curl -f https://app.your-domain.com/api/v1/health
```

**قاعدة:** لا ترقية بدون نسخة احتياطية، ولا `migrate reset` في الإنتاج أبدًا.

## 9. المراقبة

| البند | الأداة |
|---|---|
| صحة الـAPI | `curl https://app.your-domain.com/api/v1/health` كل 5 دقايق (UptimeRobot مجاني) |
| لوجات الحاويات | `docker compose -f docker-compose.prod.yml logs -f api` |
| مساحة القرص | `df -h` — تنبيه عند 80% |
| حالة قاعدة البيانات | `docker compose -f docker-compose.prod.yml exec db pg_isready` |
| الطلبات الفاشلة | ابحث في اللوج عن `ERROR` |
| طابور الرسائل | `GET /sms/stats` — لو `PENDING` بيكبر يبقى الـWorker واقف |

## 10. قائمة أمان قبل الإطلاق

- [ ] `JWT_SECRET` و`JWT_SUPER_SECRET` عشوائيين ومختلفين.
- [ ] `SUPER_ADMIN_PASSWORD` متغير عن الافتراضي.
- [ ] `CORS_ORIGINS` على دومين الواجهة فقط (مش `*`) — لو فاضي في الإنتاج الـAPI يرفض كل الطلبات.
- [ ] حدود المحاولات شغالة: 5 تسجيل/ساعة لكل IP، 10 دخول/15 دقيقة (D-25).
- [ ] HTTPS إجباري (تحويل 80 → 443).
- [ ] PostgreSQL مش مكشوف على الإنترنت (في prod مفيش `ports` للـdb).
- [ ] `sms_mode` للحسابات الجديدة = `TEST` لحد ما المدرس يفعّل الإرسال.
- [ ] نسخة احتياطية مجدولة ومجرّب استعادتها.
- [ ] fail2ban شغال على SSH.
- [ ] دخول SSH بمفتاح مش بكلمة مرور.
- [ ] `.env` مش في git (موجود في `.gitignore`).

## 11. التوسع

| المرحلة | الخطوة |
|---|---|
| حتى 50 مدرس | الإعداد الحالي كافي |
| 50–200 | نسخة API إضافية خلف Caddy/Nginx + BullMQ/Redis للرسائل |
| 200+ | read replica للتقارير + كاش للوحة + RLS كطبقة إضافية |

## 12. تكلفة تقديرية

| البند | شهريًا |
|---|---|
| VPS 4GB (Hetzner/DigitalOcean) | 6–12 دولار |
| دومين `.com` | ~1 دولار (12 سنويًا) |
| شهادة TLS | 0 (Let's Encrypt) |
| نسخ احتياطي خارجي | 1–3 دولار |
| رسائل SMS | حسب المزود (لكل رسالة) |

يعني **أقل من 15 دولار شهريًا** لخدمة 10–50 مدرس.
