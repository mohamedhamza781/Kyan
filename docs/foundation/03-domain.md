# Domain Model: Kyan - Customer Engagement

> **Governance Foundation Document 03:** Ubiquitous Language, Invariants, State Machines & Entities.

---

## 1. Domain Glossary

| Term                          | Ubiquitous Definition                                                                                                 | Identifier in Code               |
| :---------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :------------------------------- |
| **Tenant / Business**         | An isolated merchant/organization workspace with its own branches, catalog, loyalty rules, and AI Knowledge Base.     | `Business` / `businessId`        |
| **Branch**                    | A physical or operational location belonging to a single Business.                                                    | `Branch` / `branchId`            |
| **Customer Identity**         | Global unified customer account authenticated via phone number + OTP.                                                 | `CustomerAccount` / `customerId` |
| **Business Customer Profile** | Isolated per-business customer record holding points, tier, visits, and interactions for that business only.          | `BusinessCustomerProfile`        |
| **Point Batch**               | An immutable group of earned points tagged with source, earned timestamp (UTC), and expiration timestamp.             | `PointBatch`                     |
| **FEFO**                      | First-Expired, First-Out point consumption rule: earliest-expiring `PointBatch` is always deducted first.             | `consumePointsFefo`              |
| **Loyalty Tier**              | Business-configurable rank (`Bronze`, `Silver`, `Gold`, `VIP`, or custom) evaluated on visits + total points.         | `LoyaltyTier` / `tierId`         |
| **Reward Code**               | Temporary QR or unique digital coupon issued when points are redeemed for a reward.                                   | `RewardCode`                     |
| **Dynamic QR**                | Configurable QR code (`Business`, `Branch`, `Table`, `Product`, `Campaign`) with active toggle, target, and tracking. | `DynamicQr`                      |
| **Visit Cooldown**            | Business-wide waiting window preventing duplicate visit-point awards across all branches of the same business.        | `VisitCooldown`                  |
| **Purchase Submission**       | Customer-submitted purchase record + invoice image processed via OCR, anomaly detection, and manual review.           | `PurchaseSubmission`             |
| **Workflow Task**             | Event-driven interactive task (invoice request, rating, survey, suggestion) dispatched after user events.             | `WorkflowTask`                   |
| **Knowledge Base**            | Private per-business document store (PDF, Word, images, manual entries) powering its isolated AI assistant.           | `KnowledgeBase`                  |
| **Human Handoff**             | Context-preserving transfer of an AI conversation to an authorized staff member or support queue.                     | `HumanHandoff`                   |
| **Subscription**              | Business SaaS plan (`Basic`, `Pro`, `Enterprise`) with Super Admin-configured grace period and retention rules.       | `Subscription`                   |
| **Commission Rule**           | Super Admin-configured monetization rule defining commissionable transaction types and rates.                         | `CommissionRule`                 |
| **Health Data Scope**         | Restricted data boundary for `Clinics` and `Pharmacies` prohibiting cross-business commercial targeting.              | `HealthDataScope`                |

---

## 2. Invariants

| Invariant Rule                                                                                                                       | Enforcement Layer                              |
| :----------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------- |
| Every business-scoped query and command must enforce strict `businessId` tenant isolation; zero cross-tenant data leakage.           | `TenantContext` / Repository ports             |
| Points must be stored in `PointBatch` records and consumed strictly in **FEFO** order; customers cannot manually select batches.     | `loyalty` domain service                       |
| Partial point redemption + cash difference is forbidden; rewards deduct full point cost or fail with typed `InsufficientPoints`.     | `rewards` domain service                       |
| Self-cancellation and automatic point refunds for issued `RewardCode`s (`Active`) are forbidden.                                     | `rewards` domain service                       |
| Manual point adjustments and return/cancellation deductions require authorized approval and an immutable `AuditLog` entry.           | `loyalty` + `audit` domain services            |
| Purchase points are never granted on raw user input alone; OCR + duplicate/anomaly checks + approval are required.                   | `purchases` domain service                     |
| `VisitCooldown` applies across **all branches** of the same business.                                                                | `visits` domain service                        |
| The AI Assistant and Workflow Engine must never directly mutate points, approve invoices, redeem rewards, or alter business records. | `ai-assistant` / `workflows` port boundaries   |
| Sensitive medical/health data (`Clinics`, `Pharmacies`) must never be used for cross-business targeting or shared campaigns.         | `intelligence` / `campaigns` domain guards     |
| Voice messages in chat are rejected in v1; private attachments are never exposed via public URLs.                                    | `messaging` + `storage` adapters               |
| All monetary values must store an explicit ISO `currencyCode`; all timestamps must be stored in `UTC`.                               | Shared domain value objects (`Money`, `Clock`) |

---

## 3. Entity State Machines

### 3.1 Reward Code Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending : Redemption initiated
    Pending --> Active : Points deducted (FEFO) & code issued
    Active --> Redeemed : Staff validates code at business
    Active --> Expired : Expiry timestamp reached (UTC)
    Active --> Cancelled : Admin/staff policy cancellation
    Redeemed --> [*]
    Expired --> [*]
    Cancelled --> [*]
```

### 3.2 Purchase Submission Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Submitted : Customer uploads invoice image
    Submitted --> OcrProcessed : OCR extracts fields & runs anomaly check
    OcrProcessed --> PendingReview : Flagged or requires manual review
    OcrProcessed --> Approved : Auto-verified per business policy
    PendingReview --> Approved : Authorized staff approves
    PendingReview --> Rejected : Authorized staff rejects
    Approved --> [*]
    Rejected --> [*]
```

### 3.3 Workflow Task Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Scheduled : User event triggers workflow rule
    Scheduled --> Dispatched : Configured delay elapses
    Dispatched --> Reminded : No response within reminder interval
    Dispatched --> Completed : Customer completes task
    Reminded --> Completed : Customer completes task
    Reminded --> TimedOut : Timeout or closing condition reached
    Dispatched --> Closed : Manual/rule closure
    Completed --> [*]
    TimedOut --> [*]
    Closed --> [*]
```

### 3.4 Conversation & Human Handoff Lifecycle

```mermaid
stateDiagram-v2
    [*] --> AiActive : Customer starts conversation
    AiActive --> QueuedForStaff : Low AI confidence or user requests human (no staff online)
    AiActive --> StaffActive : Handoff directly to available staff
    QueuedForStaff --> StaffActive : Authorized staff claims conversation
    AiActive --> Closed : Resolved by AI / closed
    StaffActive --> Closed : Resolved by staff / closed
    Closed --> [*]
```

### 3.5 Subscription Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active : Paid via gateway or approved manual collection
    Active --> GracePeriod : Billing period expires (Super Admin duration)
    GracePeriod --> Active : Subscription renewed
    GracePeriod --> Suspended : Grace period ends without renewal
    Suspended --> Retained : Data preserved per Super Admin retention policy
    Suspended --> Active : Subscription reactivated
```
