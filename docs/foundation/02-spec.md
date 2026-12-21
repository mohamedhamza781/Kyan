# Specification: Kyan - Customer Engagement · Version 1.0

> **Governance Foundation Document 02:** Formal User Stories & Acceptance Criteria.

---

## 1. Goal

Provide a multi-tenant, multi-sector SaaS platform (**Kyan - Customer Engagement**) built as a **Modular Monolith** (`Core Platform + Industry-Specific Modules`) that enables businesses to manage isolated customer relationships, FEFO loyalty programs, multi-level QR engagement, hybrid purchase verification, event-driven workflows, campaigns, and per-business AI customer support.

---

## 2. Roles & Permissions

| Role                                                                | Permissions & Operational Scope                                                                                                                                                                                           |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Super Admin**                                                     | Manages platform tenants, branches overview, subscription packages, grace periods, data retention policies, configurable commission types/rates, central campaigns, sponsored ads, and global timezone/platform settings. |
| **Business Owner**                                                  | Full administrative control within their isolated business workspace: branches, custom RBAC roles, loyalty rules, QR codes, offers, workflows, catalog, AI Knowledge Base/persona, and analytics.                         |
| **Business Staff (Manager / Marketing / Support / Branch Manager)** | Scoped access defined by customizable RBAC permissions and branch restrictions; handles invoice approvals, reward redemptions, campaigns, feedback, and human handoff chats.                                              |
| **End Customer**                                                    | Authenticates once via phone OTP; accesses each business workspace independently (via direct link or QR) without any central business directory.                                                                          |

---

## 3. Scope (MoSCoW)

- **Must Have:**
  - Unified phone-OTP customer authentication with strict per-business data and loyalty isolation.
  - Multi-tenant business & branch management with customizable RBAC and sensitive-action Audit Logs.
  - Multi-level dynamic QR codes (`Business`, `Branch`, `Table`, `Product`, `Campaign`) and cooldown-gated visit tracking.
  - Hybrid purchase tracking (invoice image upload, OCR extraction, duplicate/anomaly detection, manual review/approval).
  - FEFO loyalty wallet (point batches, customizable tiers, manual adjustment approvals, return deductions) and digital rewards lifecycle.
  - Business & platform campaigns, sponsored ads (clearly labeled), event-driven workflows, and interactive catalog.
  - Per-business isolated AI assistant (PDF/Word/image Knowledge Base, Arabic/English/Palestinian dialect, strict zero-mutation boundaries, human handoff).
  - Bilingual (`Arabic`/`English`, `RTL`/`LTR`) installable PWA, multi-currency per business, UTC storage, and strict clinic/pharmacy health data isolation.
- **Should Have:**
  - AI sentiment analysis on feedback/complaints and AI conversation quality analytics.
  - Multi-channel unified notification center (`In-App`, `Push`, `WhatsApp`, `SMS`) with consent management.
- **Could Have:**
  - Sector-specific rule extensions via Industry Modules (`Restaurants`, `Retail`, `Pharmacies`, `Supermarkets`, `Clinics`, `Services`).
- **Won't Have (v1):**
  - Mandatory POS, ERP, Inventory, Accounting, Booking, or Delivery integrations.
  - Central public marketplace or search directory for discovering businesses.
  - Voice messages in chat.

---

## 4. User Stories & Acceptance Criteria

### Story 1: Unified Customer OTP Authentication & Tenant Isolation

**As an** end customer,  
**I want to** sign in once using my phone number and OTP and interact with each business independently via its link or QR code,  
**So that** I have a seamless login experience while keeping my data and loyalty relationship with each business completely isolated.

#### Acceptance Criteria

| ID  | Given                                                             | When                                                               | Then                                                                                                          |
| :-- | :---------------------------------------------------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| 1.1 | An unregistered or returning customer enters a valid phone number | Customer requests and submits a valid OTP within the expiry window | System authenticates the customer session and enforces rate limiting on OTP attempts                          |
| 1.2 | Authenticated customer opens Business A via its QR/link           | Customer views their profile and wallet                            | System creates/loads a Business A-scoped customer profile; zero data from Business B is accessible or visible |
| 1.3 | Customer searches for other businesses on the platform            | Customer attempts to browse a global directory                     | System provides no central business discovery or public search directory                                      |

---

### Story 2: Business Workspace, Branches, Custom RBAC & Audit Logging

**As a** Business Owner,  
**I want to** manage my business profile, branches, and staff with customizable branch-scoped RBAC roles,  
**So that** employees only access authorized branches and actions, with all sensitive operations audited.

#### Acceptance Criteria

| ID  | Given                                                                                                       | When                                                                                                                          | Then                                                                                                          |
| :-- | :---------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| 2.1 | A Business Owner is authenticated                                                                           | Owner creates default (`Manager`, `Marketing`, `Customer Support`, `Branch Manager`) or custom roles with branch restrictions | Staff users assigned that role can only access permitted modules and assigned branches                        |
| 2.2 | A staff member attempts an action outside their role or branch scope                                        | Staff submits the request                                                                                                     | System denies the action with a typed authorization error (`Forbidden`)                                       |
| 2.3 | Any authorized user performs a sensitive operation (manual point adjustment, invoice approval, role change) | Operation completes                                                                                                           | System records an immutable Audit Log entry with actor ID, business ID, action, timestamp (UTC), and metadata |

---

### Story 3: Multi-Level Dynamic QR Management & Visit Tracking

**As a** Business Owner,  
**I want to** generate and manage dynamic QR codes (`Business`, `Branch`, `Table`, `Product`, `Campaign`) and record cooldown-gated customer visits,  
**So that** customers are routed to the right service and visits are tracked accurately without abuse.

#### Acceptance Criteria

| ID  | Given                                                                                   | When                                                                  | Then                                                                                             |
| :-- | :-------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- |
| 3.1 | A dynamic QR code is active                                                             | Owner updates its destination URL/target or toggles its active status | Scans immediately reflect the new destination or reject scans if deactivated                     |
| 3.2 | Customer scans a Branch QR outside the business-configured Cooldown period              | Scan is processed                                                     | System records the visit (customer, business, branch, UTC timestamp, visit points if configured) |
| 3.3 | Customer scans any Branch QR of the same business within the configured Cooldown period | Scan is processed                                                     | System rejects awarding new visit points across all branches of that business                    |
| 3.4 | Customer opens their visit history                                                      | Customer views past activity                                          | System displays visit logs and statistics without exposing detailed purchase line items          |

---

### Story 4: Hybrid Purchase Tracking & Invoice Verification

**As a** customer and business staff member,  
**I want** customers to submit purchase invoices for OCR extraction, anomaly checks, and staff approval before points are granted,  
**So that** purchases are verified accurately without requiring POS integration.

#### Acceptance Criteria

| ID  | Given                                                              | When                                                                     | Then                                                                                         |
| :-- | :----------------------------------------------------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| 4.1 | Customer uploads an invoice image to a business workspace          | System stores the image in private cloud storage and runs OCR extraction | System extracts invoice fields and runs duplicate/anomaly checks without awarding points yet |
| 4.2 | An invoice triggers duplicate or abnormal-value rules              | Verification pipeline evaluates it                                       | System flags the submission and routes it to the manual review queue                         |
| 4.3 | Authorized staff approves or rejects a pending purchase submission | Decision is submitted                                                    | System records the audit decision and awards loyalty points only upon approval               |

---

### Story 5: FEFO Loyalty Engine & Tier Management

**As a** Business Owner,  
**I want** a configurable loyalty engine with point batches, FEFO consumption, customizable tiers, and controlled adjustments,  
**So that** points expire and redeem predictably while preventing unauthorized balance changes.

#### Acceptance Criteria

| ID  | Given                                                                              | When                                          | Then                                                                                                                                     |
| :-- | :--------------------------------------------------------------------------------- | :-------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 | Customer holds multiple point batches with different expiration dates              | Points are deducted for a reward              | System consumes batches strictly in FEFO order (earliest-expiring batch first); customer cannot manually pick batches                    |
| 5.2 | Customer views their loyalty wallet                                                | Wallet is loaded                              | System displays total earned, available, redeemed, expired points, and current tier (`Bronze`, `Silver`, `Gold`, `VIP`, or custom tiers) |
| 5.3 | Customer meets or falls below business-configured visit and total-point thresholds | Periodic or event-driven tier evaluation runs | System upgrades or downgrades the customer's tier according to business rules                                                            |
| 5.4 | Staff initiates a manual point adjustment or return/cancellation deduction         | Request is submitted                          | System requires authorized approval and writes an Audit Log entry before altering balances                                               |

---

### Story 6: Digital Rewards Issuance & Redemption Lifecycle

**As a** customer,  
**I want to** redeem available points for a reward using a temporary QR code or unique digital coupon,  
**So that** I can claim rewards securely at the business without partial cash splits.

#### Acceptance Criteria

| ID  | Given                                                               | When                                               | Then                                                                                                                |
| :-- | :------------------------------------------------------------------ | :------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| 6.1 | Customer has sufficient available points for a reward               | Customer confirms redemption                       | System deducts full points (no partial points + cash split) and issues a unique QR/Digital Coupon in `Active` state |
| 6.2 | A reward code is issued (`Active`)                                  | Customer attempts to cancel and auto-refund points | System blocks self-cancellation and automatic point refund                                                          |
| 6.3 | Staff scans/validates an `Active` reward code or the reward expires | Validation succeeds or expiry timestamp passes     | Status transitions to `Redeemed` or `Expired` (handling expired points per business policy)                         |

---

### Story 7: Offers, Campaigns & Sponsored Ads

**As a** Business Owner or Super Admin,  
**I want to** create scheduled, tier-targeted offers and campaigns with unique single-use codes, plus clearly labeled sponsored ads,  
**So that** marketing ROI is measurable and organic vs. paid content remains transparent.

#### Acceptance Criteria

| ID  | Given                                                                              | When                                                        | Then                                                                                                                                          |
| :-- | :--------------------------------------------------------------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| 7.1 | A Business Campaign or Platform Campaign is created with target tiers and schedule | Start time arrives or owner manually pauses/stops the offer | Campaign activates/deactivates accordingly and invalidates associated codes per configured policy                                             |
| 7.2 | Customer views offers inside a business workspace                                  | Offers are rendered                                         | Only that business's offers appear; sponsored ads (`Sponsored Listings`, `Sponsored Offers`, `Product Promotion`) are clearly labeled as paid |
| 7.3 | Customer redeems a unique discount code                                            | Code is used once                                           | System marks it consumed and prevents reuse while tracking campaign attribution                                                               |

---

### Story 8: Event-Driven Interactive Workflow Engine

**As a** Business Owner,  
**I want** automated interactive tasks (invoice requests, service/product ratings, surveys, suggestions) triggered after user events,  
**So that** customer engagement happens automatically at the right moment without AI mutating system data.

#### Acceptance Criteria

| ID  | Given                                                                                   | When                                                          | Then                                                                                                            |
| :-- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------- |
| 8.1 | Owner configures a workflow task with trigger event, delay, timeout, and reminder rules | A matching user event occurs (visit, purchase approval, etc.) | Platform engine schedules and dispatches the task to the customer                                               |
| 8.2 | Customer does not respond within the configured reminder interval                       | Reminder timer elapses                                        | System sends an automated reminder and closes the task when closing conditions or timeout are met               |
| 8.3 | Workflow executes an operational step                                                   | System processes the workflow                                 | Platform workflow engine executes it deterministically; AI never modifies points, invoices, or business records |

---

### Story 9: Isolated Per-Business AI Assistant & Human Handoff

**As a** Business Owner,  
**I want** an independent 24/7 AI assistant trained on my private Knowledge Base with customizable persona and seamless human handoff,  
**So that** customers get accurate bilingual/dialect answers without risking unauthorized actions or cross-tenant leaks.

#### Acceptance Criteria

| ID  | Given                                                                       | When                                                                | Then                                                                                                               |
| :-- | :-------------------------------------------------------------------------- | :------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| 9.1 | Business uploads PDF, Word, images, or manual entries to its Knowledge Base | Customer asks a question in Arabic, English, or Palestinian dialect | AI answers using only that business's Knowledge Base and configured persona (with unified platform AI name/avatar) |
| 9.2 | Customer asks AI to adjust points, approve an invoice, or redeem a reward   | AI processes the request                                            | AI refuses operational/financial mutations and never alters system state                                           |
| 9.3 | AI confidence is below threshold or customer requests a human               | Handoff triggers                                                    | Conversation transfers to available authorized staff (or queue) with full context preserved                        |
| 9.4 | Owner opens AI Analytics                                                    | Dashboard loads                                                     | System displays conversation count, top/unanswered questions, handoffs, ratings, and success rate                  |

---

### Story 10: Bilingual Messaging & Conversation Rating

**As a** customer and support staff member,  
**I want** real-time text, image, and file messaging with delivery states and post-chat ratings,  
**So that** support conversations are tracked and service quality is measurable.

#### Acceptance Criteria

| ID   | Given                                           | When                                         | Then                                                                                     |
| :--- | :---------------------------------------------- | :------------------------------------------- | :--------------------------------------------------------------------------------------- |
| 10.1 | Customer and authorized staff exchange messages | Text, image, or file attachment is sent      | Message persists with `Sent` / `Delivered` / `Seen` states and private attachment access |
| 10.2 | Customer attempts to send a voice recording     | Upload is attempted                          | System rejects voice messages as unsupported in v1                                       |
| 10.3 | Support conversation concludes                  | Customer submits rating and optional comment | System records ratings for chat experience, staff service, and response speed            |

---

### Story 11: Interactive Catalog & Customer Feedback

**As a** customer and Business Owner,  
**I want** a browsable product/service catalog and structured feedback/complaints with AI sentiment analysis,  
**So that** customers discover offerings and businesses identify recurring issues.

#### Acceptance Criteria

| ID   | Given                                                                                  | When                                     | Then                                                                                                  |
| :--- | :------------------------------------------------------------------------------------- | :--------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| 11.1 | Business populates its catalog with products, services, prices, categories, and images | Customer searches or filters the catalog | System renders localized items and tracks view/interest events without managing operational inventory |
| 11.2 | Customer submits a business, branch, product rating, complaint, suggestion, or survey  | Submission is saved                      | System triggers AI sentiment analysis and updates the business feedback and complaint dashboard       |

---

### Story 12: Platform Administration, Subscriptions & Commissions

**As a** Super Admin,  
**I want** centralized control over businesses, packages (`Basic`, `Pro`, `Enterprise`), grace periods, retention, and configurable commissions,  
**So that** the SaaS platform scales securely with flexible monetization and full data preservation.

#### Acceptance Criteria

| ID   | Given                                                                                  | When                                                                    | Then                                                                                                                                 |
| :--- | :------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| 12.1 | Super Admin creates or updates packages, commission types/rates, or grace period rules | Business subscribes via online gateway or manual admin-approved payment | System enforces package limits, applies Super Admin-defined grace period on expiry, and tracks commissions                           |
| 12.2 | A business subscription is suspended or terminated                                     | Retention policy runs                                                   | System preserves historical business and platform data per Super Admin retention settings without unauthorized cross-tenant exposure |

---

### Story 13: Notifications, Consent & Sensitive Health Data Isolation

**As a** platform operator and customer,  
**I want** unified notifications respecting user consent and strict isolation of clinic/pharmacy health data,  
**So that** communications are compliant and sensitive medical data is never used for cross-business targeting.

#### Acceptance Criteria

| ID   | Given                                                                  | When                                                                         | Then                                                                                                                          |
| :--- | :--------------------------------------------------------------------- | :--------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| 13.1 | An event triggers a notification (`In-App`, `Push`, `WhatsApp`, `SMS`) | Notification dispatcher evaluates customer preferences and marketing consent | System dispatches only through consented channels and logs delivery outcomes                                                  |
| 13.2 | A business belongs to the `Clinics` or `Pharmacies` sector             | Platform Intelligence or cross-business campaign engine runs                 | Sensitive health/medical data is strictly excluded from cross-business targeting and restricted to heightened access controls |

---

### Story 14: Bilingual PWA, Multi-Currency & UTC Localization

**As a** user (customer, staff, or admin),  
**I want** a responsive, installable Arabic/English (`RTL`/`LTR`) PWA with per-business currency and UTC-normalized timestamps,  
**So that** the platform works seamlessly across regions and devices.

#### Acceptance Criteria

| ID   | Given                                                       | When                                      | Then                                                                                                           |
| :--- | :---------------------------------------------------------- | :---------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 14.1 | User switches interface language between Arabic and English | UI renders                                | Layout switches cleanly between `RTL` and `LTR` using logical CSS properties and approved bilingual typography |
| 14.2 | A business configures its operating currency                | Any monetary value is stored or displayed | System stores the explicit ISO `currencyCode` alongside the amount and stores all timestamps in `UTC`          |
