# Worklog (internal, keeps every run on track)

Reference docs (approved, read-only): /downloads/01-Architecture-Planning-v1-*.md, PRD-*.md,
Database-Design-Diagrams-*.md, schema-1-*.txt (Prisma), schema-09*.txt (DBML), 00-summary-reference.txt.

## Environment facts
- Node 22, npm 10 (slow cold cache: full install needs several 110s windows), pnpm available via corepack.
- No Docker daemon -> docker-compose.yml and Dockerfiles are authored and documented, not executed here.
- No PostgreSQL server binaries, but npm package `embedded-postgres` (PG 19) works -> scripts/dev-db.mjs.
- bash calls are capped at 120s; each agent run is capped at 35 min -> work in slices, keep state in this file.
- Background processes are killed when a bash call returns: start DB + API + curl inside ONE call.

## Status board
- [x] Phase 3 (partial): monorepo, Prisma schema copied from approved doc, Nest bootstrap, config,
      date/billing utilities, Prisma+Audit+Tenants+Auth modules, docker files, dev-db script. Committed.
- [ ] Phase 3 (rest): finish npm install, prisma migrate against embedded PG, health check proof,
      README, docs site scaffold + first deploy.
- [~] Modules written (not yet compiled): auth, tenants, audit, students, guardians, class-groups.
- [x] Backend complete (phases 4-9) + 8 e2e tests green + seed script.
- [x] Frontend (phase 10): all pages built, tsc clean, vite build + PWA service worker OK.
- [x] Docs site (MkDocs Arabic RTL, 18 pages) + GitHub repo + Pages live.
- [x] Phase 11 deployment guide + executive summary page.
- [x] Visual check with real Chrome screenshots at 390/1280 + 4 UI fixes.
- [x] 17 unit tests (dates/billing) + 8 e2e, all green.
- [x] CI workflow (.github/workflows/ci.yml): api build+tests, web build, docs --strict.
- [x] 2026-12-26 full repo review (security/perf/UI/tests/docs) — see "Review 2026-12-26" below.
- [ ] Remaining this week: final review pass, executive summary refresh on Friday, revoke the
      temporary GitHub token (ghp_ in /tmp/gh-token + ~/.git-credentials) at the end.

## Review 2026-12-26 (implemented, verified)
Security: RateLimitService+Guard+decorator (register 5/h IP, login 10/15m IP+email, super login 5/15m),
strict CORS in production (empty CORS_ORIGINS -> origin false + warning), trust proxy 1, masked phone
in console SMS logs, enableShutdownHooks.
Performance: PaymentsService.getPaidMap (kills N+1 in payments list/summary + attendance getSession),
SQL-side filtering in listStudentsWithStatus/summary, single preload in sms.enqueueForAttendanceSession,
15s subscription-state cache with explicit invalidation (settings/billing confirm/super-admin).
UI: ErrorBoundary, per-route document.title, skip link + main#main + nav aria-labels + :focus-visible,
label htmlFor/id pairing, aria-label on filters, explicit loading states (students/groups/payments/attendance),
real Cairo font link, prefers-reduced-motion, favicon.svg.
Tests: 29 unit (5 rate limiter + 7 pagination) + 12 e2e, all green.
Docs: changelog 2026-12-26 section, D-25/D-26/D-27, testing/deployment/troubleshooting/frontend/auth pages.

## Repo / deploy facts
- GitHub repo: https://github.com/bunyandigital/student-saas (public, main branch)
- Docs: https://bunyandigital.github.io/student-saas/ (gh-pages branch, .nojekyll)
- Push method: token in /tmp/gh-token; `git push https://github.com/bunyandigital/student-saas.git main:main`
- Docs deploy: mkdocs build -f docs/mkdocs.yml then copy docs/site to /tmp/docs-deploy and force-push to gh-pages.
- Local stack for tests: PGDATA_DIR=/tmp/pgdata node scripts/dev-db.mjs & then npx ts-node -T src/main.ts &

## Decisions taken (mirror into docs/docs/decisions.md at the end of each phase)
1. npm workspaces dropped -> two independent apps (apps/api, apps/web) with root scripts. Reason: npm
   workspace resolution made installs dramatically slower in this environment; no shared package yet.
2. No @nestjs/cli: build with tsc (tsconfig.build.json), dev with ts-node. Fewer dependencies.
3. JWT: single access token (7d) for tenant users, separate secret namespace for super admins (1d).
4. Tenant lifecycle is computed on read (TenantsService.getSubscriptionState) and persisted on change;
   no cron needed for correctness. Billing snapshot creation stays in BillingModule.
5. Billing period math in one pure utility (common/utils/billing-period.ts) shared by Tenants+Billing.
6. Assessments (PRD 5.6) folded into phase 9 (Reports & Dashboard) because the parent's phase list
   did not name it and it is a P0-adjacent competitive feature that needs students+groups first.
