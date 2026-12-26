# NTrip Pro — Production Release Checklist (V1.9.2 RC)

**Overall Status:** **HOLD before `2.0.0` commercial launch.** Mandatory external gates remain `PENDING` or `BLOCKED` inside the local sandbox.

---

## Mandatory Go-Live Control Gates (GATE A – GATE H)

| Gate | Scope | Status | Evidence & Notes |
| --- | --- | --- | --- |
| **GATE A** | Code, Types, Localization & Build | **PASS** | `tsc --noEmit` passed; `compile_applet` succeeded; `358` i18n keys verified across `vi, en, zh, ja`; `bun audit` 0 vulnerabilities (323 packages); `26/26` test files (`693/693` tests passed, `0` skipped). |
| **GATE B** | Functional Workflows & Routes | **PENDING** | Unit/integration suites cover booking lifecycle, multi-service 360, operations, finance, and `/admin/setup` route aliasing. Real browser Playwright E2E (`86` scenarios, `0` skipped) is **BLOCKED** locally (no Chromium cache) — must run in GitHub Actions CI. |
| **GATE C** | Security Controls & Headers | **PASS** | Verified in source & tests: server-side auth & tenant checks, constant-time webhook & cron signature checks, HSTS (`max-age=31536000; includeSubDomains`), CSP, HTML escaping in map pins, rate limiting, SSRF host blocking, redacted logs, zero `dangerouslySetInnerHTML`/`eval`/wildcard CORS. Live penetration/smoke verification remains pending deployment. |
| **GATE D** | Database, Migrations & Auth (Live Supabase) | **BLOCKED** | 9 forward-only SQL migrations (`202612230001`–`202612230009`) audited in code/tests. Live Supabase project, RLS two-tenant test (`Tenant A` vs `Tenant B`), Storage buckets, and backup restore drill require external credentials. |
| **GATE E** | Payment Verification (Live payOS v2) | **BLOCKED** | Create/status/webhook/refund endpoints and idempotency/fail-closed guards pass unit/integration tests. Live sandbox + VND 10,000 real payment/webhook/manual refund round-trip requires merchant credentials and owner approval. |
| **GATE F** | Email Verification (Live Resend) | **BLOCKED** | 13×4 multilingual templates, fail-closed queue logging, and `DEMO`-only simulation pass unit/integration tests. Live SPF/DKIM/DMARC verification and 4-locale inbox delivery test require Resend credentials. |
| **GATE G** | Deployment, Domain & Direct Routing (Vercel) | **PENDING** | `vercel.json` includes security headers, cron, and `/vi|/en|/zh|/ja|/admin/:path*` rewrites. Git push (`.git` absent here), preview deployment, and live HTTPS smoke test remain pending externally. |
| **GATE H** | Business Acceptance & Owner Sign-Off | **PENDING** | Requires written owner approval after GATE B, D, E, F, and G pass, before bumping version from `1.9.2` RC to `2.0.0` Commercial Ready. |

---

## Release Decision
- **Staging / Owner-Guided Setup (`V1.9.2` RC):** **GO**
- **Commercial Production (`V2.0.0` Live Payments & Customer Mail):** **HOLD** until GATE B, D, E, F, G, and H all show `PASS` with recorded evidence.
