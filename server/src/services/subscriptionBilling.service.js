/**
 * Subscription lifecycle (ported from the Kyan domain model, Story 12).
 *
 *   Active --(period ends)--> GracePeriod --(grace ends)--> Suspended
 *   GracePeriod/Suspended/Retained --(renewal approved by Super Admin)--> Active
 *
 * - The grace period length comes from the Super Admin platform policy (kyan_platform_policies).
 * - Data is NEVER deleted on suspension (dataRetained stays true).
 * - The legacy Establishment.subscriptionStatus is kept in sync because the tenant middleware
 *   blocks "suspended" workspaces: Active/GracePeriod -> "active", Suspended/Retained -> "suspended".
 */
const { pool } = require("../config/db");
const { Establishment } = require("../models");

const BILLING_PERIOD_DAYS = 30;
const DAY_MS = 86_400_000;
const PLAN_TIERS = ["Basic", "Pro", "Enterprise"];
const PLAN_LABEL_AR = { Basic: "أساسي", Pro: "احترافي", Enterprise: "احترافي" };

const ALLOWED_TRANSITIONS = {
  Active: ["GracePeriod", "Suspended"],
  GracePeriod: ["Active", "Suspended"],
  Suspended: ["Retained", "Active"],
  Retained: ["Active"],
};
const canTransition = (from, to) => (ALLOWED_TRANSITIONS[from] || []).includes(to);

const DEFAULT_PLANS = [
  { tier: "Basic", maxBranches: 1, maxMonthlyCampaigns: 2 },
  { tier: "Pro", maxBranches: 5, maxMonthlyCampaigns: 10 },
  { tier: "Enterprise", maxBranches: 50, maxMonthlyCampaigns: 100 },
];

function planDto(r) {
  return {
    tier: r.tier,
    maxBranches: r.max_branches,
    maxMonthlyCampaigns: r.max_monthly_campaigns,
    priceAmount: Number(r.price_amount),
    currencyCode: r.currency_code,
  };
}

async function listPlans() {
  let { rows } = await pool.query(`SELECT * FROM kyan_subscription_plans`);
  if (rows.length === 0) {
    for (const p of DEFAULT_PLANS) {
      await pool.query(
        `INSERT INTO kyan_subscription_plans (tier, max_branches, max_monthly_campaigns) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
        [p.tier, p.maxBranches, p.maxMonthlyCampaigns],
      );
    }
    ({ rows } = await pool.query(`SELECT * FROM kyan_subscription_plans`));
  }
  return PLAN_TIERS.map((t) => rows.find((r) => r.tier === t)).filter(Boolean).map(planDto);
}

function subDto(r) {
  return {
    businessId: r.business_id,
    planTier: r.plan_tier,
    status: r.status,
    paymentMethod: r.payment_method,
    currentPeriodStart: r.current_period_start,
    currentPeriodEnd: r.current_period_end,
    graceEndsAt: r.grace_ends_at,
    suspendedAt: r.suspended_at,
    dataRetained: r.data_retained,
  };
}

async function getSubscription(businessId) {
  const { rows } = await pool.query(`SELECT * FROM kyan_subscriptions WHERE business_id = $1`, [businessId]);
  return rows[0] ? subDto(rows[0]) : null;
}

async function getGraceDays() {
  const { rows } = await pool.query(`SELECT grace_period_days FROM kyan_platform_policies ORDER BY updated_at DESC LIMIT 1`);
  return rows[0]?.grace_period_days ?? 7;
}

async function syncEstablishment(businessId, status, planTier) {
  const legacyStatus = status === "Active" || status === "GracePeriod" ? "active" : "suspended";
  const update = { subscriptionStatus: legacyStatus };
  if (planTier) update.plan = PLAN_LABEL_AR[planTier];
  await Establishment.findOneAndUpdate({ _id: businessId }, update);
}

// Super Admin approves a (manual) payment: creates or renews the subscription for a new 30-day period.
async function activateSubscription(businessId, planTier, paymentMethod, now = new Date()) {
  const end = new Date(now.getTime() + BILLING_PERIOD_DAYS * DAY_MS);
  await pool.query(
    `INSERT INTO kyan_subscriptions
       (business_id, plan_tier, status, payment_method, current_period_start, current_period_end, grace_ends_at, suspended_at, data_retained, updated_at)
     VALUES ($1,$2,'Active',$3,$4,$5,NULL,NULL,TRUE,NOW())
     ON CONFLICT (business_id) DO UPDATE SET
       plan_tier = EXCLUDED.plan_tier, status = 'Active', payment_method = EXCLUDED.payment_method,
       current_period_start = EXCLUDED.current_period_start, current_period_end = EXCLUDED.current_period_end,
       grace_ends_at = NULL, suspended_at = NULL, data_retained = TRUE, updated_at = NOW()`,
    [businessId, planTier, paymentMethod, now, end],
  );
  await syncEstablishment(businessId, "Active", planTier);
  return getSubscription(businessId);
}

async function saveStatus(businessId, fields) {
  await pool.query(
    `UPDATE kyan_subscriptions SET status = $2, grace_ends_at = $3, suspended_at = $4, data_retained = TRUE, updated_at = NOW()
     WHERE business_id = $1`,
    [businessId, fields.status, fields.graceEndsAt ?? null, fields.suspendedAt ?? null],
  );
}

// Applies the time-based transitions for one business. Returns the (possibly updated) subscription or null.
async function evaluateLifecycle(businessId, now = new Date()) {
  const sub = await getSubscription(businessId);
  if (!sub) return null;
  const graceDays = await getGraceDays();
  const periodEnd = new Date(sub.currentPeriodEnd);

  if (sub.status === "Active" && now >= periodEnd) {
    const graceEndsAt = new Date(periodEnd.getTime() + graceDays * DAY_MS);
    if (now >= graceEndsAt && canTransition("Active", "Suspended")) {
      await saveStatus(businessId, { status: "Suspended", graceEndsAt, suspendedAt: now });
    } else if (canTransition("Active", "GracePeriod")) {
      await saveStatus(businessId, { status: "GracePeriod", graceEndsAt });
    }
  } else if (
    sub.status === "GracePeriod" &&
    sub.graceEndsAt &&
    now >= new Date(sub.graceEndsAt) &&
    canTransition("GracePeriod", "Suspended")
  ) {
    await saveStatus(businessId, { status: "Suspended", graceEndsAt: sub.graceEndsAt, suspendedAt: now });
  }

  const updated = await getSubscription(businessId);
  if (updated.status !== sub.status) await syncEstablishment(businessId, updated.status);
  return updated;
}

async function evaluateAll(now = new Date()) {
  const { rows } = await pool.query(`SELECT business_id FROM kyan_subscriptions WHERE status IN ('Active','GracePeriod')`);
  let changed = 0;
  for (const r of rows) {
    const before = (await getSubscription(r.business_id)).status;
    const after = (await evaluateLifecycle(r.business_id, now)).status;
    if (before !== after) changed += 1;
  }
  return { checked: rows.length, changed };
}

const SCHEDULER_INTERVAL_MS = Number(process.env.SUBSCRIPTION_CHECK_INTERVAL_MS) || 60 * 60 * 1000;
function startSubscriptionScheduler() {
  const tick = () => evaluateAll().catch((err) => console.error("subscription scheduler:", err.message));
  setTimeout(tick, 15_000).unref?.();
  setInterval(tick, SCHEDULER_INTERVAL_MS).unref?.();
  console.log("subscription scheduler: شغّال، بيفحص كل ساعة.");
}

module.exports = {
  PLAN_TIERS,
  listPlans,
  getSubscription,
  activateSubscription,
  evaluateLifecycle,
  evaluateAll,
  startSubscriptionScheduler,
  planDto,
};
