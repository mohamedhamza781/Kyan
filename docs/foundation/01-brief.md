# Brief: Kyan - Customer Engagement

> **Governance Foundation Document 01:** High-Level Vision, Purpose & Boundaries.

---

## 1. Executive Summary

**Kyan - Customer Engagement** is a multi-tenant, multi-sector SaaS platform (`Core Platform + Industry-Specific Modules`) designed to strengthen the relationship between businesses and their customers through an integrated digital system combining:

- Loyalty programs (points, FEFO expiration, tiers, and digital rewards).
- Visit and hybrid purchase tracking (multi-level QR + invoice OCR + manual review).
- Interactive engagement workflows, offers, and marketing campaigns.
- Per-business AI customer service assistant with strict operational boundaries and human handoff.
- Customer feedback, complaints, and behavioral intelligence.

The platform operates across three strict levels:

1. **Platform Level:** Centralized administration by the Super Admin (tenants, subscriptions, packages, commissions, central campaigns, ads, global settings, and platform intelligence).
2. **Business Level:** An isolated digital workspace per business containing its profile, branches, catalog, customers, loyalty rules, offers, workflows, messaging, and independent AI Knowledge Base.
3. **Customer Level:** A unified phone-OTP login for customers with strictly isolated per-business profiles, loyalty wallets, visits, and interactions. There is **no central marketplace or public business discovery directory**.

---

## 2. Problem Statement

Businesses struggle to maintain structured, sustainable post-visit customer relationships, relying on fragmented tools (WhatsApp, social media, spreadsheets, paper punch cards):

- **Low Customer Retention:** Lack of structured incentives for repeat visits.
- **Fragmented Data & Poor Visibility:** Inability to track active vs. churned customers, branch performance, popular products, or campaign ROI.
- **Customer Support Overhead:** Repetitive inquiries consuming staff time without 24/7 availability or structured conversation history.
- **Customer Friction:** No unified digital experience to track points, rewards, visits, invoices, or complaints per business.
- **Platform Needs:** Multi-tenant isolation at scale while supporting diverse sectors without building separate codebases.

---

## 3. Target Audience & Users

| User Persona                     | Value Proposition                                                                                                                                                                                 |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Super Admin (Platform Owner)** | Manages tenants, subscriptions, grace periods, configurable commissions, central campaigns, sponsored ads, and privacy-compliant platform intelligence.                                           |
| **Business Owner & Staff**       | Configures branch-aware loyalty programs, QR codes, offers, event-driven workflows, catalog, feedback tracking, and a dedicated AI assistant within an isolated tenant workspace.                 |
| **End Customer**                 | Logs in once via phone OTP and accesses each business independently (via link or QR) to track visits, submit purchase invoices, earn/redeem FEFO points, chat with AI/staff, and submit feedback. |

### Target Launch Sectors

1. Restaurants & Cafes
2. Retail & Clothing Stores
3. Pharmacies
4. Supermarkets
5. Clinics & Medical Centers
6. Service Companies

---

## 4. Business Model & Platform Policies

- **Hybrid Revenue Model:**
  - **Subscriptions:** Fixed tiers (`Basic`, `Pro`, `Enterprise`) with feature/limit differentiation and no free trial by default.
  - **Configurable Commissions:** Commission types and rates are dynamically configured by the Super Admin.
  - **Campaigns & Ads:** Fees for `Sponsored Listings`, `Sponsored Offers`, and `Product Promotion` (clearly labeled vs. organic content).
  - **Payments:** Electronic payment gateways and manual collection with admin approval.
- **Grace Period & Data Retention:**
  - Subscription grace period duration and post-expiry behavior are configured by the Super Admin.
  - Platform and business data are retained as a core platform asset under Super Admin retention policies, subject to strict tenant isolation and sensitive health/medical data restrictions.

---

## 5. Success Metrics & Non-Functional Targets

- **Scalability:** Architected as a **Modular Monolith** (Node.js / Express / TypeScript + PostgreSQL + Redis + React/Vite PWA) targeting thousands of businesses and hundreds of thousands of customers.
- **Strict Tenant & Health Data Isolation:** Zero cross-tenant data leakage; medical/clinical data from clinics and pharmacies is strictly isolated from cross-business commercial targeting.
- **Bilingual & Localization:** Full Arabic and English UI (`RTL`/`LTR`), multi-language business content, per-business currency code stored with monetary values, and `UTC` timestamp storage with configurable timezone display.
- **PWA-First Launch:** Installable responsive PWA with Service Worker, push notifications, and offline caching where applicable (no native mobile apps at launch).

---

## 6. Boundaries & Out-of-Scope (v1)

**Kyan - Customer Engagement** is strictly focused on Customer Engagement, Loyalty & Marketing Intelligence. It is **NOT**:

- A Point of Sale (POS) system or mandatory POS integration.
- An ERP, Inventory Management, or Accounting system.
- A full operational management, appointment/booking, or delivery/order-fulfillment system.
- A centralized public marketplace or search directory for discovering businesses.
- A voice-messaging platform (voice messages in chat are out of scope in v1).
- An autonomous AI financial actor (the AI assistant cannot modify points, approve invoices, redeem rewards, or alter business records).
