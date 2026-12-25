# دليل المطوّر: إزاي تضيف موديول جديد

الدليل ده مكتوب عشان أي مهندس يكمل بعدي (أو أنا في جلسة تانية) من غير ما يعيد اكتشاف القواعد.

## 1. القواعد الثابتة (متتكسرهاش)

1. **`tenantId` من التوكن فقط** — ممنوع تقرأه من body/query/params.
2. **كل استعلام فيه `where: { id, tenantId }`** — ممنوع `findUnique({ where: { id } })` على كيان تابع لـtenant.
3. **السجل مش بتاع الـtenant = 404** مش 403.
4. **كل عملية حسّاسة → `AuditService.log`** (بالقيمة القديمة والجديدة والسبب).
5. **أي عملية كتابة على كيان جديد** لازم تكون محمية بـ`SubscriptionGuard` لو الإضافة ممنوعة على الحساب الموقوف.
6. **مفيش حذف نهائي** — أرشفة (`archivedAt`) للكيانات اللي PRD حددها.
7. **الوقت**: استخدم `common/utils/dates.ts` — ممنوع `new Date()` في حسابات منطقية بدون تحويل محلي.

## 2. خطوات إضافة موديول

### أ) الـschema

```prisma
model NewThing {
  id        String   @id @default(uuid(7)) @db.Uuid
  tenantId  String   @map("tenant_id") @db.Uuid
  tenant    Tenant   @relation(fields: [tenantId], references: [id])
  name      String
  archivedAt DateTime? @map("archived_at")
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("new_things")
  @@index([tenantId])
}
```

```bash
npm run db:migrate    # ينشئ migration ويطبقها
```

### ب) الـDTO (تحقق صريح)

```ts
export class CreateNewThingDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;
}
```

### ج) الـService (المنطق + التدقيق)

```ts
@Injectable()
export class NewThingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(tenantId: string, userId: string, dto: CreateNewThingDto) {
    const created = await this.prisma.newThing.create({ data: { tenantId, name: dto.name } });
    await this.audit.log({
      tenantId, userId,
      entityType: 'NEW_THING', entityId: created.id,
      action: AUDIT_ACTIONS.CREATED, newValue: { name: created.name },
    });
    return created;
  }

  async findOne(tenantId: string, id: string) {
    const found = await this.prisma.newThing.findFirst({ where: { id, tenantId } });
    if (!found) throw new NotFoundException('العنصر غير موجود');
    return found;
  }
}
```

### د) الـController

```ts
@ApiTags('new-things')
@ApiBearerAuth()
@Controller('new-things')
export class NewThingsController {
  constructor(private readonly service: NewThingsService) {}

  @UseGuards(SubscriptionGuard)
  @Post()
  create(@CurrentUser() auth: RequestAuth, @Body() dto: CreateNewThingDto) {
    return this.service.create(auth.tenantId, auth.userId, dto);
  }

  @Get(':id')
  findOne(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.findOne(auth.tenantId, id);
  }
}
```

### هـ) الـModule والتسجيل

```ts
@Module({ controllers: [NewThingsController], providers: [NewThingsService], exports: [NewThingsService] })
export class NewThingsModule {}
```

ضيفه في `app.module.ts` جوه `imports`.

### و) الاختبار

```ts
it('isolates the new module between tenants', async () => {
  const created = await api()
    .post('/api/v1/new-things')
    .set('Authorization', 'Bearer ' + tokenA)
    .send({ name: 'شيء' })
    .expect(201);

  await api()
    .get('/api/v1/new-things/' + created.body.id)
    .set('Authorization', 'Bearer ' + tokenB)
    .expect(404);
});
```

### ز) التوثيق

- صفحة في `docs/docs/modules/` + مدخل في `mkdocs.yml`.
- القرارات الجديدة في `decisions.md`.
- الـendpoints في `api.md`.

## 3. قائمة مراجعة قبل الـcommit

- [ ] `npx tsc --noEmit` نظيف.
- [ ] `npm test` و`npm run test:e2e` ناجحين.
- [ ] اختبار عزل tenants للسجلات الجديدة.
- [ ] `AuditService.log` على كل تغيير حساس.
- [ ] الحقول الجديدة في الـDTO بـ`class-validator`.
- [ ] الصفحة في التوثيق + `mkdocs build` ناجح.
- [ ] commit صغير ورسالة واضحة (`feat(api): ...` / `docs: ...`).

## 4. أخطاء شائعة (من تجربة البناء الفعلي)

| الخطأ | النتيجة | الصح |
|---|---|---|
| `findUnique({ where: { id } })` | تسريب بيانات tenant آخر | `findFirst({ where: { id, tenantId } })` |
| حساب تواريخ بـ`new Date()` مباشرة | جلسة الساعة 11 مساءً تتحسب غلط | `toCivil` / `startOfLocalDay` |
| تخزين `sessionDate` كـtimestamp | تكرار جلسات لنفس اليوم | `@db.Date` + `parseIsoDate` |
| إنشاء فاتورة في كل قراءة | فواتير مكررة | `upsert` + قيد فريد + معالجة `P2002` |
| إرسال SMS من الـController | رسائل مكررة/بطيئة | أنشئ `SmsRequest` وسيب الـWorker |
| مقارنة `Decimal` كـnumber | أخطاء تقريب في المبالغ | `Number(x)` عند العرض فقط، `Prisma.Decimal` في الحساب |
