# Kyan — Customer Engagement Platform

**Kyan** is a multi-tenant, multi-sector SaaS customer engagement, loyalty, and marketing intelligence platform built with **React**, **Node.js**, **Express**, and **PostgreSQL**.

---

## Overview

Kyan helps businesses (restaurants, cafes, retail stores, pharmacies, clinics, and service providers) build lasting customer relationships through an integrated digital ecosystem operating across three strict levels:

1. **Platform Level (Super Admin):**
   - Multi-tenant establishment management & onboarding
   - Subscription plans (`Basic`, `Pro`, `Enterprise`) & lifecycle billing
   - Configurable commission rules & centralized platform campaigns
   - Global policies & strict health-data isolation for medical sectors

2. **Business Level (Isolated Workspace):**
   - Branch management (enforced by subscription plan limits) & staff roles
   - Digital menu / interactive product catalog & promotions
   - Customer CRM, visit tracking, & RFM behavioral segmentation
   - FEFO point batches, loyalty tiers, coupons, & reward codes (`KYAN-XXXX`)
   - Event-driven follow-ups, conversation ratings, & consent-aware notifications
   - WhatsApp integration (Baileys) & isolated per-business AI assistant

3. **Customer Level (Bilingual PWA & WebChat):**
   - Installable bilingual PWA (`RTL` Arabic / `LTR` English) with multi-currency support
   - Public menu & lead capture
   - Real-time WebChat (`Socket.IO`) with OTP/password authentication
   - Loyalty wallet, coupons, active reward codes, meal photo uploads, & ratings

---

## Tech Stack

- **Frontend (`client/`):** React 18, Vite, Material UI (MUI), React Router, TanStack Query, Socket.IO Client
- **Backend (`server/`):** Node.js, Express, Socket.IO, PostgreSQL, Redis (optional caching & rate limiting), Baileys, Web Push (VAPID), JWT, Zod

---

## Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL 16+
- Redis (optional, for caching & distributed rate limiting)

### 1. Backend Setup (`server/`)
```bash
cd server
npm install
cp .env.example .env   # Configure DATABASE_URL, JWT_SECRET, etc.
npm run dev            # Runs on http://localhost:5000
```

### 2. Frontend Setup (`client/`)
```bash
cd client
npm install
cp .env.example .env   # Configure VITE_API_URL if needed
npm run dev            # Runs on http://localhost:5173
```

---

## License

Licensed under the [MIT License](LICENSE.md).
