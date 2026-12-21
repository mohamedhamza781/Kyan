# Architecture: Kyan - Customer Engagement

> **Governance Foundation Document 04:** Architecture Drivers, Subsystem Boundaries, Hexagonal Ports & Topology.

---

## 1. Quality Attributes Driving Architectural Decisions

| Quality Attribute                    | Requirement Target                                          | Architectural Implication                                                                                                                                                     |
| :----------------------------------- | :---------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Strict Tenant & Health Isolation** | Zero cross-tenant or medical data leaks                     | Mandatory `businessId` scoping in all tenant repositories; `HealthDataScope` guard blocking Clinics/Pharmacies data from cross-business targeting.                            |
| **Hexagonal Modularity**             | Decoupled domain logic                                      | **Modular Monolith** (`Node.js / Express / TypeScript`) where domain modules communicate via public interfaces and never import Express, PostgreSQL, or vendor SDKs directly. |
| **Horizontal Scalability**           | Thousands of businesses, hundreds of thousands of customers | Stateless Express API nodes, PostgreSQL with indexed tenant keys, Redis caching, and Redis-backed background queues for OCR, AI, workflows, and notifications.                |
| **Bilingual PWA & Localization**     | Full Arabic/English (`RTL`/`LTR`), multi-currency           | React + Vite + TypeScript installable PWA with Service Worker, CSS logical properties, explicit `currencyCode` per monetary value, and `UTC` timestamps.                      |
| **Data Preservation & Recovery**     | Zero unintended data loss; Super Admin retention            | Continuous/periodic backups to isolated storage, periodic restore drills, defined RTO/RPO, and Super Admin-governed retention policies.                                       |

---

## 2. Component Topology

```mermaid
flowchart TD
    PWA["React + Vite + TypeScript PWA (RTL/LTR)"]
    API["Express HTTP Boundary (Auth, Rate Limit, RBAC, Validation)"]

    subgraph Monolith["Modular Monolith (Core + Industry Modules)"]
        CORE["Core Modules (Identity, Tenancy, QR, Visits, Purchases, Loyalty, Rewards, Campaigns, Catalog, Feedback, Messaging, Billing, Audit)"]
        IND["Industry Modules (Restaurants, Retail, Pharmacies, Supermarkets, Clinics, Services)"]
        AI["Separated AI Engines (Knowledge Base, AI Conversation, Analytics, Recommendation)"]
        WF["Event-Driven Workflow & Notification Engines"]
    end

    PG[("PostgreSQL (Tenant-Isolated Data + Audit Logs)")]
    RD[("Redis (Cache + Session/OTP + Async Job Queues)")]
    PORTS["Abstract External Ports (AI, OCR, Storage, Payment, SMS, WhatsApp, Push)"]

    PWA --> API
    API --> CORE
    API --> IND
    API --> AI
    CORE --> WF
    CORE --> PG
    IND --> PG
    AI --> PG
    WF --> RD
    CORE --> RD
    Monolith --> PORTS
```

---

## 3. Subsystem & Module Responsibilities

### 3.1 Core Platform Modules

- **Identity & Authentication:** Unified Customer Phone-OTP login (rate-limited, session-hardened) and Staff/Super Admin authentication.
- **Tenant, Business & Branch Management:** Isolated business workspaces, branch hierarchies, and sector registration.
- **RBAC & Audit Logs:** Customizable business roles with branch-level restrictions and immutable audit trails for sensitive operations.
- **QR Management & Visits:** 5-level dynamic QR codes (`Business`, `Branch`, `Table`, `Product`, `Campaign`) and business-wide `VisitCooldown` enforcement.
- **Purchase Tracking:** Invoice upload orchestration, OCR extraction, duplicate/anomaly detection, and manual review queue.
- **Loyalty & Rewards Engine:** `PointBatch` ledger with strict **FEFO** deduction, customizable tiers, manual/return approvals, and `RewardCode` lifecycle.
- **Offers, Campaigns & Ads:** Business & Platform campaigns, single-use codes, and clearly labeled sponsored placements.
- **Workflow Engine:** Event-driven interactive tasks (`Scheduled -> Dispatched -> Reminded -> Completed/TimedOut/Closed`).
- **Messaging & Feedback:** Bidirectional text/image/file chat (`Sent`/`Delivered`/`Seen`, no voice in v1), ratings, complaints, and surveys.
- **Catalog & Analytics:** Interactive non-inventory product/service catalog and business/platform intelligence dashboards.
- **Subscription & Billing:** `Basic`/`Pro`/`Enterprise` plans, Super Admin-configured grace periods, retention policies, and configurable commission rules.

### 3.2 Industry-Specific Modules

Plug into Core Platform interfaces to apply sector-specific business rules and data guards for:

- Restaurants & Cafes, Retail & Clothing, Pharmacies, Supermarkets, Clinics & Medical Centers, and Service Companies.

### 3.3 Separated AI Architecture

AI capabilities are isolated from financial/operational mutations:

- **Knowledge Management:** Per-business private ingestion (PDF, Word, images, manual entries).
- **AI Conversation Engine:** Bilingual (`Arabic`, `English`, Palestinian dialect) Q&A with unified platform avatar/name, per-business persona, and **Human Handoff**.
- **AI Analytics & Sentiment Engine:** Conversation quality metrics and feedback sentiment analysis.

---

## 4. Abstract External Ports (Adapter-Deferred)

External service providers are **not hardcoded** in the architecture; each integration is defined as an explicit TypeScript Port interface, with concrete adapters and providers selected at implementation time and verified via offline contract tests:

| Port Interface                          | Responsibility                                                                                                                    |
| :-------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `AiProviderPort`                        | LLM completion, embeddings, and document knowledge extraction.                                                                    |
| `OcrPort`                               | Invoice image field extraction for hybrid purchase verification.                                                                  |
| `ObjectStoragePort`                     | Private cloud storage for invoices, KB files, catalog media, and chat/complaint attachments (no public URLs for sensitive files). |
| `PaymentGatewayPort`                    | Electronic subscription and campaign/ad payment processing.                                                                       |
| `SmsPort` / `WhatsAppPort` / `PushPort` | Multi-channel OTP and consented notification delivery.                                                                            |
| `Clock` / `IdGeneratorPort`             | Deterministic UTC time and unique ID generation for pure domain testing.                                                          |
