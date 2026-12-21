/**
 * Consent-aware customer notification dispatch (ported from the Kyan domain model, Story 13).
 *
 * Rules:
 * - A channel is used only if the customer explicitly allowed it for THIS business.
 * - Marketing messages additionally require marketingOptIn; Transactional messages do not.
 * - No consent record means nothing is sent on any channel.
 * - Every attempt (Sent / SkippedNoConsent / Failed) is written to kyan_notification_logs.
 * - The same (customer, channel, idempotencyKey) is never delivered twice.
 */
const crypto = require("crypto");
const { pool } = require("../config/db");

const CHANNELS = ["InApp", "Push", "WhatsApp", "Sms"];
const CATEGORIES = ["Transactional", "Marketing"];

async function getConsent(businessId, customerId) {
  const { rows } = await pool.query(
    `SELECT * FROM kyan_notification_consents WHERE business_id = $1 AND customer_id = $2`,
    [businessId, customerId],
  );
  if (!rows[0]) return null;
  return { allowedChannels: rows[0].allowed_channels, marketingOptIn: rows[0].marketing_opt_in, updatedAt: rows[0].updated_at };
}

async function saveConsent(businessId, customerId, { allowedChannels, marketingOptIn }) {
  await pool.query(
    `INSERT INTO kyan_notification_consents (business_id, customer_id, allowed_channels, marketing_opt_in, updated_at)
     VALUES ($1, $2, $3::jsonb, $4, NOW())
     ON CONFLICT (business_id, customer_id) DO UPDATE
     SET allowed_channels = EXCLUDED.allowed_channels, marketing_opt_in = EXCLUDED.marketing_opt_in, updated_at = NOW()`,
    [businessId, customerId, JSON.stringify(allowedChannels), marketingOptIn],
  );
}

async function recordLog({ businessId, customerId, channel, category, status, title, idempotencyKey, detail }) {
  await pool.query(
    `INSERT INTO kyan_notification_logs
       (id, business_id, customer_id, channel, category, status, title, idempotency_key, detail)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [`ntf_${crypto.randomBytes(8).toString("hex")}`, businessId, customerId, channel, category, status, title, idempotencyKey || null, detail || null],
  );
}

// Concrete delivery per channel. Returns { ok, detail? }.
async function sendOnChannel(channel, { businessId, customer, title, body }) {
  try {
    if (channel === "Push") {
      if (!customer.waId) return { ok: false, detail: "no waId" };
      const sent = await require("./push.service").sendPush(customer.waId, { title, body });
      return sent ? { ok: true } : { ok: false, detail: "no active push subscription" };
    }
    if (channel === "WhatsApp") {
      if (!customer.waId) return { ok: false, detail: "no waId" };
      await require("./whatsapp.service").sendMessage(customer.waId, `${title}\n${body}`.trim(), businessId);
      return { ok: true };
    }
    // InApp (no customer inbox yet) and Sms (no provider bound) are not deliverable in this build.
    return { ok: false, detail: `${channel} provider not configured` };
  } catch (err) {
    return { ok: false, detail: String(err.message || err).slice(0, 200) };
  }
}

async function alreadySent(businessId, customerId, channel, idempotencyKey) {
  if (!idempotencyKey) return false;
  const { rows } = await pool.query(
    `SELECT 1 FROM kyan_notification_logs
     WHERE business_id = $1 AND customer_id = $2 AND channel = $3 AND idempotency_key = $4 AND status = 'Sent' LIMIT 1`,
    [businessId, customerId, channel, idempotencyKey],
  );
  return rows.length > 0;
}

// Dispatches one notification to one customer across the requested channels.
async function dispatchWithConsent({ businessId, customer, category, channels, title, body, idempotencyKey }) {
  const customerId = String(customer._id);
  const consent = await getConsent(businessId, customerId);
  const dispatched = [];
  const skipped = [];
  const failed = [];
  const duplicates = [];

  for (const channel of channels) {
    const hasChannelConsent = Boolean(consent && consent.allowedChannels.includes(channel));
    const hasCategoryConsent = category === "Transactional" || Boolean(consent?.marketingOptIn);

    if (!hasChannelConsent || !hasCategoryConsent) {
      skipped.push(channel);
      await recordLog({ businessId, customerId, channel, category, status: "SkippedNoConsent", title, idempotencyKey });
      continue;
    }
    if (await alreadySent(businessId, customerId, channel, idempotencyKey)) {
      duplicates.push(channel);
      continue;
    }
    const res = await sendOnChannel(channel, { businessId, customer, title, body });
    await recordLog({
      businessId,
      customerId,
      channel,
      category,
      status: res.ok ? "Sent" : "Failed",
      title,
      idempotencyKey,
      detail: res.detail,
    });
    (res.ok ? dispatched : failed).push(channel);
  }
  return { customerId, dispatched, skipped, failed, duplicates };
}

module.exports = { CHANNELS, CATEGORIES, getConsent, saveConsent, dispatchWithConsent };
