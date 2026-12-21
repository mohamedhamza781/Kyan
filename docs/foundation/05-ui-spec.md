# UI & Screen Logic Specification: Kyan - Customer Engagement · Version 1.0

> **Governance Foundation Document 05:** Exact Screen Inventory, Visual Rules, Business Logic, and API Bindings.

---

## 1. Design System & Theme Surfaces ("Letterpress Stamp")

All UI surfaces follow the **Letterpress Stamp** aesthetic (`web/src/styles/tokens.css`) and bilingual `RTL`/`LTR` layout rules (`IBM Plex Sans Arabic`, `IBM Plex Sans`, `IBM Plex Mono`, `tabular-nums`, hairline `#E2E0DA` borders, glassmorphic `StatCard` elevation, `EntityMark`, and `Stamp` badges).

| Surface                  | Component             | Theme Class             | Primary Surface                                | Secondary / Accent                                                              |
| :----------------------- | :-------------------- | :---------------------- | :--------------------------------------------- | :------------------------------------------------------------------------------ |
| **Platform Super Admin** | `SuperAdminDashboard` | `.kyan-theme-dashboard` | Warm off-white / White (`#FAFAF7` / `#FFFFFF`) | Ink Black (`#0A0A09`) 256px sidebar rail & interactive triggers                 |
| **Business Workspace**   | `BusinessDashboard`   | `.kyan-theme-business`  | White / Paper (`#FFFFFF` / `#FAFAF7`)          | Dynamic per-business brand color (`--business-brand-accent`, default `#064e3b`) |
| **End-Customer PWA**     | `CustomerPwa`         | `.kyan-theme-business`  | White / Paper (`#FFFFFF` / `#FAFAF7`)          | Dynamic per-business brand color (`--business-brand-accent`)                    |

**Global UI Invariants:**

1. **Strict Tenant Isolation:** `CustomerPwa` never exposes a central business discovery directory or cross-business search. Customers access each business solely via direct link or QR code.
2. **Bilingual & Localization:** Switching between Arabic (`RTL`) and English (`LTR`) updates logical layout direction; monetary values always pair amount with explicit ISO `currencyCode`; all persisted timestamps are normalized to `UTC`.
3. **Paid Content Labeling:** Any sponsored listing or promoted offer is visibly labeled (`Sponsored`).

---

## 2. Surface 1: Super Admin Dashboard (`web/src/views/SuperAdminDashboard.tsx`)

Accessible to **Super Admin**. Uses a 256px ink-black sidebar rail (`.kyan-rail`) with 5 sections:

| Section Key   | Screen Title                | Screen Logic & Functional Rules                                                                                                                                                                           | API Binding                            |
| :------------ | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| `overview`    | Platform Overview           | Displays platform-wide KPIs (`StatCard`s), active tenants, subscription status summary, and operational health.                                                                                           | `GET /health`                          |
| `tenants`     | Tenant Management           | Lists onboarded businesses and branch counts; enforces strict tenant isolation and heightened protection for `Clinics` and `Pharmacies` health data.                                                      | —                                      |
| `plans`       | Packages, Grace & Retention | Configures subscription tiers (`Basic`, `Pro`, `Enterprise`), dynamic **grace period** rules on expiry, and **data retention policies** (data is preserved as a core asset and never arbitrarily purged). | `POST /api/v1/platform/billing-policy` |
| `commissions` | Commission Rules            | Configures flexible platform commission types and rates dynamically across events/tenants.                                                                                                                | `POST /api/v1/platform/commissions`    |
| `campaigns`   | Platform Campaigns & Ads    | Manages central platform-wide campaigns and clearly labeled `Sponsored` ads.                                                                                                                              | —                                      |

---

## 3. Surface 2: Business Dashboard (`web/src/views/BusinessDashboard.tsx`)

Accessible to **Business Owner** and authorized **Business Staff** (scoped by custom RBAC roles and branch assignments). Contains 8 sections:

| Section Key | Screen Title                | Screen Logic & Functional Rules                                                                                                                                                                                                                                          | API Binding                                                                                    |
| :---------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `overview`  | Business Overview           | Displays business KPIs: visits, pending invoice reviews, loyalty point totals, and customer feedback summary.                                                                                                                                                            | —                                                                                              |
| `branches`  | Workspace, Branches & RBAC  | Manages business workspace settings, branches, and custom/default RBAC roles (`Manager`, `Marketing`, `Customer Support`, `Branch Manager`) with branch-level restrictions and immutable Audit Logging for sensitive actions.                                            | `POST /api/v1/businesses/:businessId/workspace`<br>`POST /api/v1/businesses/:businessId/roles` |
| `qr`        | Dynamic QR Management       | Creates and manages multi-level dynamic QRs (`Business`, `Branch`, `Table`, `Product`, `Campaign`). Updating destination URL or toggling active state takes effect immediately on subsequent scans.                                                                      | `PATCH /api/v1/businesses/:businessId/qr/:qrId`                                                |
| `invoices`  | Invoice Review Queue        | Displays customer-submitted invoice images, OCR-extracted fields, and duplicate/anomaly flags. Authorized staff approve or reject submissions; loyalty points are awarded **only upon approval** and recorded in the Audit Log.                                          | `POST /api/v1/businesses/:businessId/purchases/:submissionId/review`                           |
| `loyalty`   | FEFO Loyalty & Tiers        | Configures point earning/expiration rules, customizable tiers (`Bronze`, `Silver`, `Gold`, `VIP`, or custom), **FEFO** batch consumption (earliest-expiring batch first), and controlled manual adjustments/return deductions requiring authorization and audit logging. | —                                                                                              |
| `campaigns` | Offers & Campaigns          | Creates scheduled, tier-targeted offers and campaigns with single-use unique discount codes and instant pause/stop controls.                                                                                                                                             | `POST /api/v1/businesses/:businessId/campaigns`                                                |
| `ai`        | AI Knowledge Base & Handoff | Uploads private per-business Knowledge Base sources (PDF, Word, images, manual entries) and configures persona. AI is strictly read-only (refuses point/invoice/reward mutations) and triggers **Human Handoff** to staff when confidence is low or requested.           | `POST /api/v1/businesses/:businessId/ai/knowledge`                                             |
| `feedback`  | Feedback & Sentiment        | Displays customer ratings, complaints, suggestions, and survey results enriched with AI sentiment analysis.                                                                                                                                                              | —                                                                                              |

---

## 4. Surface 3: End-Customer PWA (`web/src/views/CustomerPwa.tsx`)

Accessible to **End Customers** inside a single business context (via business link or QR).

### 4.1 Entry Flows (Pre-Tab / Header Actions)

1. **Unified Phone-OTP Authentication:**
   - Customer enters phone number and requests OTP (`POST /api/v1/auth/otp/request`), then submits code (`POST /api/v1/auth/otp/verify`) with rate limiting enforced.
   - Upon entering a business workspace, system loads/creates an isolated profile strictly scoped to `:businessId`.
2. **QR Scan & Cooldown-Gated Visit Tracking:**
   - Scanning a business/branch QR (`POST /api/v1/businesses/:businessId/qr/:qrId/scan`) records the visit (UTC timestamp) and awards visit points only if outside the business-wide branch **Cooldown** window.

### 4.2 Customer Workspace Tabs (5 Tabs)

| Tab Key     | Screen Title             | Screen Logic & Functional Rules                                                                                                                                                                                                                                  | API Binding                                                                                                                                                |
| :---------- | :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loyalty`   | Loyalty Wallet & Rewards | Displays earned, available, redeemed, and expired points plus current tier. Redeeming a reward deducts full points via **FEFO** (no partial cash split) and issues an `Active` QR/digital coupon that cannot be self-cancelled or auto-refunded by the customer. | `GET /api/v1/businesses/:businessId/customers/:customerId/wallet`<br>`POST /api/v1/businesses/:businessId/rewards/redeem`                                  |
| `purchases` | Purchases & Invoices     | Allows uploading an invoice image for OCR extraction and anomaly checking (`Pending` until staff approval) and viewing visit/submission status without exposing cross-tenant data.                                                                               | `POST /api/v1/businesses/:businessId/purchases`                                                                                                            |
| `offers`    | Offers & Catalog         | Lists active offers scoped exclusively to the current business (with `Sponsored` labels where applicable), supports searching/filtering the interactive product/service catalog, and redeems single-use offer codes.                                             | `GET /api/v1/businesses/:businessId/offers`<br>`POST /api/v1/businesses/:businessId/catalog/search`<br>`POST /api/v1/businesses/:businessId/offers/redeem` |
| `assistant` | AI Assistant & Support   | Bilingual/Palestinian-dialect chat grounded strictly in the current business's Knowledge Base, with seamless **Human Handoff** to support staff. Voice recordings are explicitly rejected as unsupported in v1.                                                  | `POST /api/v1/businesses/:businessId/ai/chat`                                                                                                              |
| `feedback`  | Feedback & Ratings       | Submits business, branch, or product ratings, complaints, suggestions, or survey responses tied to the isolated business workspace.                                                                                                                              | `POST /api/v1/businesses/:businessId/feedback`                                                                                                             |
