/**
 * Business-configurable loyalty tiers (ported from the Kyan domain model, Story 5).
 *
 * A customer's tier is the HIGHEST-ranked tier whose thresholds are ALL met:
 *   visitsCount >= minVisits AND totalPointsEarned >= minTotalPoints
 * The result is stored on CustomerProfile.tier (string tier name).
 */
const crypto = require("crypto");
const { pool } = require("../config/db");
const { CustomerProfile } = require("../models");

const DEFAULT_TIERS = [
  { name: "Bronze", minVisits: 0, minTotalPoints: 0, rankOrder: 1 },
  { name: "Silver", minVisits: 3, minTotalPoints: 100, rankOrder: 2 },
  { name: "Gold", minVisits: 10, minTotalPoints: 500, rankOrder: 3 },
  { name: "VIP", minVisits: 25, minTotalPoints: 1500, rankOrder: 4 },
];

function rowToTier(r) {
  return {
    id: r.id,
    name: r.name,
    minVisits: r.min_visits,
    minTotalPoints: r.min_total_points,
    rankOrder: r.rank_order,
  };
}

// Returns the business tiers; if none are configured yet, the defaults are persisted first.
async function listTiers(businessId) {
  let { rows } = await pool.query(
    `SELECT * FROM kyan_loyalty_tiers WHERE business_id = $1 ORDER BY rank_order ASC`,
    [businessId],
  );
  if (rows.length === 0) {
    await replaceTiers(businessId, DEFAULT_TIERS);
    ({ rows } = await pool.query(
      `SELECT * FROM kyan_loyalty_tiers WHERE business_id = $1 ORDER BY rank_order ASC`,
      [businessId],
    ));
  }
  return rows.map(rowToTier);
}

// Replaces the whole tier ladder atomically.
async function replaceTiers(businessId, tiers) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM kyan_loyalty_tiers WHERE business_id = $1`, [businessId]);
    for (const t of tiers) {
      await client.query(
        `INSERT INTO kyan_loyalty_tiers (id, business_id, name, min_visits, min_total_points, rank_order)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [`tier_${crypto.randomBytes(6).toString("hex")}`, businessId, t.name, t.minVisits, t.minTotalPoints, t.rankOrder],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

function pickTier(tiers, visits, totalEarned) {
  const eligible = tiers
    .filter((t) => visits >= t.minVisits && totalEarned >= t.minTotalPoints)
    .sort((a, b) => b.rankOrder - a.rankOrder);
  return eligible[0] || null;
}

// Evaluates one profile document (already loaded) and persists a changed tier.
async function evaluateProfileTier(profile, tiers) {
  const target = pickTier(tiers, profile.visitsCount || 0, profile.totalPointsEarned || 0);
  const name = target ? target.name : null;
  const changed = name !== null && name !== profile.tier;
  if (changed) {
    profile.tier = name;
    await profile.save();
  }
  return { tier: name, changed };
}

async function evaluateCustomerTier(businessId, customerId) {
  const profile = await CustomerProfile.findOne({ customerId, establishmentId: businessId });
  if (!profile) return null;
  const tiers = await listTiers(String(businessId));
  return evaluateProfileTier(profile, tiers);
}

async function evaluateAllCustomers(businessId) {
  const tiers = await listTiers(String(businessId));
  const profiles = await CustomerProfile.find({ establishmentId: businessId });
  let changed = 0;
  for (const p of profiles) {
    const r = await evaluateProfileTier(p, tiers);
    if (r.changed) changed += 1;
  }
  return { total: profiles.length, changed };
}

module.exports = { DEFAULT_TIERS, listTiers, replaceTiers, pickTier, evaluateCustomerTier, evaluateAllCustomers };
