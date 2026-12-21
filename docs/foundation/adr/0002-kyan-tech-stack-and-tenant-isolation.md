# ADR-0002: Kyan Tech Stack and Tenant Isolation

Status: Accepted · 2026-11-28 · Owner: Muath R Abu Ouda

## Context

**Kyan - Customer Engagement** requires a scalable multi-tenant SaaS architecture (`Core Platform + Industry-Specific Modules`) supporting thousands of businesses, hundreds of thousands of customers, bilingual (`Arabic`/`English`, `RTL`/`LTR`) PWA delivery, asynchronous OCR/AI/workflow processing, and strict per-business data isolation.

## Decision

1. **Backend Stack:** Node.js + Express + TypeScript organized as a **Modular Monolith** with strict Hexagonal Ports & Adapters boundaries.
2. **Database & Cache/Queues:** PostgreSQL as the primary relational store with mandatory `businessId` tenant scoping; Redis for caching, OTP/session state, and asynchronous background job queues.
3. **Frontend Stack:** React + Vite + TypeScript delivered as an installable, responsive **PWA** (no native mobile apps in v1).
4. **Customer Identity:** Unified global phone-number + OTP authentication (`CustomerAccount`) mapped to strictly isolated per-business profiles (`BusinessCustomerProfile`), with zero central business directory.
5. **Deferred Provider Adapters:** External AI, OCR, Object Storage, Payment Gateway, SMS, and WhatsApp providers are abstracted behind TypeScript Port interfaces and bound per adapter at implementation time.

## Consequences

- Single deployable backend simplifies local verification (`npm run check`), atomic transactions, and audit logging while preserving clean module extraction paths via Redis queues.
- Strict repository-level `businessId` scoping prevents cross-tenant data leakage across all modules.
- Health/medical data (`Clinics`, `Pharmacies`) is guarded by `HealthDataScope` to prevent cross-business commercial targeting.
- All new npm packages must be pinned and approved in `docs/standards/dependencies.md` before installation.
