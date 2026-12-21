# Operations Runbook: Kyan - Customer Engagement

> **Governance Standards Document:** Local startup, health verification, triage, and rollback procedures.

---

## 1. Local Development Startup

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` and `DATABASE_URL`.
2. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d
   ```
3. Initialize schema and seed sample data:
   ```bash
   npx tsx src/adapters/postgres/seed.ts
   ```
4. Start the Express API server:
   ```bash
   npx tsx src/server.ts
   ```
5. Start the bilingual React PWA dev server:
   ```bash
   npx vite
   ```

---

## 2. Health & Verification Checks

- **API Liveness:** `GET /health` must return `200 { "ok": true, "service": "kyan-customer-engagement" }`.
- **Full Verification:**
  - `npx tsx --test "tests/**/*.test.ts"`
  - `npm run typecheck`
  - `npm run deps`
  - `npm run secrets`
  - `node bin/governance.mjs audit:design`

---

## 3. Roll back

1. Roll back first, debug second: revert the faulty deployment artifact or disable the affected feature flag before investigating.
2. Never delete or weaken failing tests; fix the underlying code or adapter.
3. Preserve all PostgreSQL data (`data_retained = true`) and audit logs during incident recovery.
