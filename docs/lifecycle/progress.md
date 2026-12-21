# Engineering Progress: Kyan - Customer Engagement

Updated: 2026-12-12

## Core Milestones Completed

- **Phase 0: Foundation & Governance Setup**
  - Completed `docs/foundation/01-brief.md` for **Kyan - Customer Engagement** (3-level SaaS: Platform, Business, Customer).
  - Authored `docs/foundation/02-spec.md` with 14 formal User Stories and Gherkin Acceptance Criteria.
  - Cryptographically locked all 14 stories in `.governance/state.json` (Audit Block 5).
  - Defined `docs/foundation/03-domain.md` (Ubiquitous Language, Invariants, and 5 Entity State Machines).
  - Defined `docs/foundation/04-architecture.md` (Modular Monolith + Hexagonal Ports & Adapters + Abstract External Ports).

## Completed Phase

- **Phase 1: Threat Modeling & Architectural Readiness**
  - Record ADR-0002 (Kyan Tech Stack & Tenant Isolation).
  - Complete STRIDE Threat Models (`docs/lifecycle/threat-model/story-1.md` through `story-14.md`).
  - Run `node bin/governance.mjs check` to verify baseline governance compliance.

## Active Phase

- **Phase 2: Infrastructure Adapters, Express HTTP API & React/Vite PWA**
  - Connected the customer catalog view to the tenant-scoped catalog search API and PostgreSQL adapter.
  - Limited catalog query and category input lengths at the HTTP boundary.

## Stories Lifecycle

- [x] Story 1: Unified Customer OTP Authentication & Tenant Isolation (Domain & Tests Passing)
- [x] Story 2: Business Workspace, Branches, Custom RBAC & Audit Logging (Domain & Tests Passing)
- [x] Story 3: Multi-Level Dynamic QR Management & Visit Tracking (Domain & Tests Passing)
- [x] Story 4: Hybrid Purchase Tracking & Invoice Verification (Domain & Tests Passing)
- [x] Story 5: FEFO Loyalty Engine & Tier Management (Domain & Tests Passing)
- [x] Story 6: Digital Rewards Issuance & Redemption Lifecycle (Domain & Tests Passing)
- [x] Story 7: Offers, Campaigns & Sponsored Ads (Domain & Tests Passing)
- [x] Story 8: Event-Driven Interactive Workflow Engine (Domain & Tests Passing)
- [x] Story 9: Isolated Per-Business AI Assistant & Human Handoff (Domain & Tests Passing)
- [x] Story 10: Bilingual Messaging & Conversation Rating (Domain & Tests Passing)
- [x] Story 11: Interactive Catalog & Customer Feedback (Domain & Tests Passing)
- [x] Story 12: Platform Administration, Subscriptions & Commissions (Domain & Tests Passing)
- [x] Story 13: Notifications, Consent & Sensitive Health Data Isolation (Domain & Tests Passing)
- [x] Story 14: Bilingual PWA, Multi-Currency & UTC Localization (Domain & Tests Passing)

## Remaining Phase 2 Work

- PostgreSQL & Redis repository adapters
- Express HTTP boundary routers & Zod validation
- React + Vite + TypeScript bilingual PWA (70-20-10 design system)
