const express = require("express");
const crypto = require("crypto");
const { pool } = require("../config/db");
const { protect, allowRoles } = require("../middleware/auth.middleware");

const router = express.Router();

function requireBusinessAccess(req, res, next) {
  if (!req.user) return res.status(401).json({ ok: false, error: "Unauthorized" });
  if (req.user.role === "super_admin") return next();
  if (req.user.establishmentId && String(req.user.establishmentId) === String(req.params.businessId)) {
    return next();
  }
  return res.status(403).json({ ok: false, error: "Forbidden for this business" });
}

const requireStaffBusiness = [protect, allowRoles("establishment_admin", "super_admin"), requireBusinessAccess];
const requireSuperAdmin = [protect, allowRoles("super_admin")];

const ALLOWED_SECTORS = ["Restaurants", "Retail", "Supermarkets", "Services"];

async function writeAudit(businessId, actorId, action, metadata = {}) {
  const id = `aud_${crypto.randomBytes(6).toString("hex")}`;
  await pool.query(
    `INSERT INTO kyan_audit_logs (id, business_id, actor_id, action, metadata) VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [id, businessId, String(actorId || "system"), action, JSON.stringify(metadata)],
  );
}

function evaluateTier(visitsCount, totalEarned) {
  if (visitsCount >= 25 || totalEarned >= 1500) return "VIP";
  if (visitsCount >= 10 || totalEarned >= 500) return "Gold";
  if (visitsCount >= 3 || totalEarned >= 100) return "Silver";
  return "Bronze";
}

router.get("/sectors", (_req, res) => {
  res.json({ ok: true, sectors: ALLOWED_SECTORS });
});

router.post("/otp/request", async (req, res, next) => {
  try {
    const phoneE164 = String(req.body?.phoneE164 || "").trim();
    if (!phoneE164) return res.status(400).json({ ok: false, error: "phoneE164 is required" });
    const id = `otp_${crypto.randomBytes(8).toString("hex")}`;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO kyan_otp_challenges (id, phone_e164, code, expires_at) VALUES ($1, $2, $3, $4)`,
      [id, phoneE164, code, expiresAt],
    );
    res.json({ ok: true, challengeId: id, expiresAt });
  } catch (err) {
    next(err);
  }
});

router.post("/otp/verify", async (req, res, next) => {
  try {
    const phoneE164 = String(req.body?.phoneE164 || "").trim();
    const code = String(req.body?.code || "").trim();
    const { rows } = await pool.query(
      `SELECT * FROM kyan_otp_challenges WHERE phone_e164 = $1 AND verified = FALSE ORDER BY created_at DESC LIMIT 1`,
      [phoneE164],
    );
    const challenge = rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ ok: false, error: "OTP expired or not found" });
    }
    if (challenge.attempts >= 5) {
      return res.status(429).json({ ok: false, error: "Too many OTP attempts" });
    }
    if (challenge.code !== code) {
      await pool.query(`UPDATE kyan_otp_challenges SET attempts = attempts + 1 WHERE id = $1`, [challenge.id]);
      return res.status(400).json({ ok: false, error: "Invalid OTP code" });
    }
    await pool.query(`UPDATE kyan_otp_challenges SET verified = TRUE WHERE id = $1`, [challenge.id]);
    res.json({ ok: true, customerId: `cust_${crypto.createHash("sha256").update(phoneE164).digest("hex").slice(0, 12)}` });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/roles", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_custom_roles WHERE business_id = $1 ORDER BY created_at DESC`,
      [req.params.businessId],
    );
    res.json({ ok: true, roles: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/roles", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const id = `role_${crypto.randomBytes(6).toString("hex")}`;
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ ok: false, error: "Role name is required" });
    const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
    const allowedBranchIds = Array.isArray(req.body?.allowedBranchIds) ? req.body.allowedBranchIds : [];
    const { rows } = await pool.query(
      `INSERT INTO kyan_custom_roles (id, business_id, name, permissions, allowed_branch_ids)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb) RETURNING *`,
      [id, req.params.businessId, name, JSON.stringify(permissions), JSON.stringify(allowedBranchIds)],
    );
    res.status(201).json({ ok: true, role: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/qr", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_dynamic_qrs WHERE business_id = $1 ORDER BY created_at DESC`,
      [req.params.businessId],
    );
    res.json({ ok: true, qrs: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/qr", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const id = `qr_${crypto.randomBytes(6).toString("hex")}`;
    const level = String(req.body?.level || "Branch");
    const targetRoute = String(req.body?.targetRoute || `/b/${req.params.businessId}`);
    const cooldownMinutes = Number(req.body?.cooldownMinutes ?? 60);
    const { rows } = await pool.query(
      `INSERT INTO kyan_dynamic_qrs (id, business_id, level, branch_id, target_route, cooldown_minutes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, req.params.businessId, level, req.body?.branchId || null, targetRoute, cooldownMinutes],
    );
    res.status(201).json({ ok: true, qr: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/establishments/:businessId/qr/:qrId", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE kyan_dynamic_qrs
       SET target_route = COALESCE($3, target_route),
           active = COALESCE($4, active),
           updated_at = NOW()
       WHERE id = $1 AND business_id = $2 RETURNING *`,
      [req.params.qrId, req.params.businessId, req.body?.targetRoute ?? null, req.body?.active ?? null],
    );
    if (!rows[0]) return res.status(404).json({ ok: false, error: "QR not found" });
    res.json({ ok: true, qr: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/qr/:qrId/scan", async (req, res, next) => {
  try {
    const { businessId, qrId } = req.params;
    const customerId = String(req.body?.customerId || "guest");
    const { rows: qrs } = await pool.query(`SELECT * FROM kyan_dynamic_qrs WHERE id = $1 AND business_id = $2`, [qrId, businessId]);
    const qr = qrs[0];
    if (qr && !qr.active) return res.status(400).json({ ok: false, error: "QR code is inactive" });
    const cooldownMins = Number(qr?.cooldown_minutes ?? 60);
    const { rows: recent } = await pool.query(
      `SELECT * FROM kyan_qr_visits WHERE business_id = $1 AND customer_id = $2 AND visited_at > NOW() - ($3 || ' minutes')::interval LIMIT 1`,
      [businessId, customerId, String(cooldownMins)],
    );
    const inCooldown = recent.length > 0;
    const pointsAwarded = inCooldown ? 0 : 10;
    const visitId = `vis_${crypto.randomBytes(6).toString("hex")}`;
    await pool.query(
      `INSERT INTO kyan_qr_visits (id, business_id, qr_id, customer_id, points_awarded) VALUES ($1, $2, $3, $4, $5)`,
      [visitId, businessId, qrId, customerId, pointsAwarded],
    );
    if (pointsAwarded > 0) {
      const batchId = `batch_${crypto.randomBytes(6).toString("hex")}`;
      await pool.query(
        `INSERT INTO kyan_point_batches (id, business_id, customer_id, total_points, remaining_points, expires_at, source)
         VALUES ($1, $2, $3, $4, $4, NOW() + INTERVAL '180 days', 'visit')`,
        [batchId, businessId, customerId, pointsAwarded],
      );
    }
    res.json({ ok: true, visitRecorded: !inCooldown, cooldownRejected: inCooldown, pointsAwarded, targetRoute: qr?.target_route || `/b/${businessId}` });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/customers/:customerId/wallet", async (req, res, next) => {
  try {
    const { businessId, customerId } = req.params;
    const { rows: batches } = await pool.query(
      `SELECT * FROM kyan_point_batches WHERE business_id = $1 AND customer_id = $2`,
      [businessId, customerId],
    );
    const { rows: visits } = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM kyan_qr_visits WHERE business_id = $1 AND customer_id = $2`,
      [businessId, customerId],
    );
    const now = Date.now();
    let available = 0;
    let totalEarned = 0;
    let expired = 0;
    for (const b of batches) {
      totalEarned += Number(b.total_points);
      if (new Date(b.expires_at).getTime() <= now) expired += Number(b.remaining_points);
      else available += Number(b.remaining_points);
    }
    const redeemed = Math.max(0, totalEarned - available - expired);
    let currentTierName = evaluateTier(visits[0]?.cnt || 0, totalEarned);
    try {
      const loyaltyTierService = require("../services/loyaltyTier.service");
      const tierEval = await loyaltyTierService.evaluateCustomerTier(businessId, customerId);
      if (tierEval?.tierName) currentTierName = tierEval.tierName;
    } catch (_err) {
      // fallback to evaluateTier
    }
    res.json({ ok: true, wallet: { available, totalEarned, redeemed, expired, currentTierName } });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/invoices", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_invoice_submissions WHERE business_id = $1 ORDER BY created_at DESC`,
      [req.params.businessId],
    );
    res.json({ ok: true, invoices: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/invoices", async (req, res, next) => {
  try {
    const id = `inv_${crypto.randomBytes(6).toString("hex")}`;
    const customerId = String(req.body?.customerId || "guest");
    const declaredAmount = Number(req.body?.declaredAmount || 0);
    const currencyCode = String(req.body?.currencyCode || "ILS");
    const fileName = String(req.body?.fileName || "receipt.jpg");
    const { rows: existing } = await pool.query(
      `SELECT id FROM kyan_invoice_submissions WHERE business_id = $1 AND customer_id = $2 AND declared_amount = $3 AND file_name = $4 LIMIT 1`,
      [req.params.businessId, customerId, declaredAmount, fileName],
    );
    const flags = [];
    if (declaredAmount > 500) flags.push("AbnormalAmount");
    if (existing.length > 0) flags.push("DuplicateInvoice");
    const { rows } = await pool.query(
      `INSERT INTO kyan_invoice_submissions (id, business_id, customer_id, declared_amount, currency_code, file_name, ocr_confidence, flags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING *`,
      [id, req.params.businessId, customerId, declaredAmount, currencyCode, fileName, flags.length ? 0.72 : 0.96, JSON.stringify(flags)],
    );
    res.status(201).json({
      ok: true,
      submission: rows[0],
      ocrExtracted: { amount: declaredAmount, currencyCode, invoiceNumber: `OCR-${id.slice(-4).toUpperCase()}` },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/invoices/:submissionId/review", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const decision = req.body?.decision === "Approved" ? "Approved" : "Rejected";
    const { rows } = await pool.query(
      `UPDATE kyan_invoice_submissions
       SET status = $3, reviewed_by = $4, updated_at = NOW()
       WHERE id = $1 AND business_id = $2 RETURNING *`,
      [req.params.submissionId, req.params.businessId, decision, String(req.body?.staffId || "owner")],
    );
    const sub = rows[0];
    if (!sub) return res.status(404).json({ ok: false, error: "Submission not found" });
    if (decision === "Approved") {
      const pts = Math.max(1, Math.round(Number(sub.declared_amount)));
      const batchId = `batch_${crypto.randomBytes(6).toString("hex")}`;
      const expiresAt = new Date(Date.now() + 180 * 86400000).toISOString();
      await pool.query(
        `INSERT INTO kyan_point_batches (id, business_id, customer_id, total_points, remaining_points, expires_at, source)
         VALUES ($1, $2, $3, $4, $4, $5, 'invoice')`,
        [batchId, req.params.businessId, sub.customer_id, pts, expiresAt],
      );
      try {
        const { CustomerProfile } = require("../models");
        const loyaltyTierService = require("../services/loyaltyTier.service");
        const profile = await CustomerProfile.findOneAndUpdate(
          { customerId: sub.customer_id, establishmentId: req.params.businessId },
          { $inc: { pointsBalance: pts, totalPointsEarned: pts } },
          { new: true },
        );
        if (profile) {
          await loyaltyTierService.evaluateCustomerTier(req.params.businessId, sub.customer_id);
        }
      } catch (syncErr) {
        console.warn("invoice review: failed to sync CustomerProfile/tier:", syncErr.message);
      }
    }
    await writeAudit(req.params.businessId, req.body?.staffId || "owner", `invoice_${decision.toLowerCase()}`, { submissionId: sub.id, customerId: sub.customer_id });
    res.json({ ok: true, submission: sub });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/fefo/consume", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const customerId = String(req.body?.customerId || "");
    let needed = Number(req.body?.points || 0);
    if (!customerId || needed <= 0) return res.status(400).json({ ok: false, error: "customerId and positive points required" });
    const { rows: batches } = await pool.query(
      `SELECT * FROM kyan_point_batches
       WHERE business_id = $1 AND customer_id = $2 AND remaining_points > 0 AND expires_at > NOW()
       ORDER BY expires_at ASC`,
      [req.params.businessId, customerId],
    );
    const totalAvailable = batches.reduce((s, b) => s + Number(b.remaining_points), 0);
    if (totalAvailable < needed) return res.status(400).json({ ok: false, error: "Insufficient FEFO points" });
    const consumedPoints = needed;
    for (const b of batches) {
      if (needed <= 0) break;
      const take = Math.min(Number(b.remaining_points), needed);
      await pool.query(`UPDATE kyan_point_batches SET remaining_points = remaining_points - $2 WHERE id = $1`, [b.id, take]);
      needed -= take;
    }
    try {
      const { CustomerProfile } = require("../models");
      const profile = await CustomerProfile.findOne({ customerId, establishmentId: req.params.businessId });
      if (profile) {
        profile.pointsBalance = Math.max(0, (profile.pointsBalance || 0) - consumedPoints);
        await profile.save();
      }
    } catch (syncErr) {
      console.warn("fefo/consume: failed to sync CustomerProfile:", syncErr.message);
    }
    res.json({ ok: true, remainingAvailable: totalAvailable - consumedPoints });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/kb", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_ai_knowledge_base WHERE business_id = $1 ORDER BY created_at DESC`,
      [req.params.businessId],
    );
    res.json({ ok: true, documents: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/kb", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const id = `kb_${crypto.randomBytes(6).toString("hex")}`;
    const { rows } = await pool.query(
      `INSERT INTO kyan_ai_knowledge_base (id, business_id, source_type, title, content)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, req.params.businessId, String(req.body?.sourceType || "ManualEntry"), String(req.body?.title || "Untitled"), String(req.body?.content || "")],
    );
    res.status(201).json({ ok: true, document: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/workflows", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_workflows WHERE business_id = $1 ORDER BY created_at DESC`,
      [req.params.businessId],
    );
    res.json({ ok: true, workflows: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/workflows", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const id = `wf_${crypto.randomBytes(6).toString("hex")}`;
    const { rows } = await pool.query(
      `INSERT INTO kyan_workflows (id, business_id, trigger_event, task_type, delay_minutes)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, req.params.businessId, String(req.body?.triggerEvent || "VisitRecorded"), String(req.body?.taskType || "RatingRequest"), Number(req.body?.delayMinutes || 15)],
    );
    res.status(201).json({ ok: true, workflow: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/audit-logs", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM kyan_audit_logs WHERE business_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.params.businessId],
    );
    res.json({ ok: true, logs: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/ai/chat", async (req, res, next) => {
  try {
    const { businessId } = req.params;
    const messageText = String(req.body?.messageText || "").trim();
    const requestHuman = Boolean(req.body?.requestHuman);
    const conversationId = String(req.body?.conversationId || "conv-1");
    const isMutation = /\b(add|adjust|give|approve|redeem|delete)\b.*\b(points?|invoice|reward)\b|نقاط|فاتورة|اعتماد/i.test(messageText);

    if (isMutation) {
      await pool.query(
        `INSERT INTO kyan_ai_logs (id, business_id, conversation_id, question, handed_off, refused_mutation) VALUES ($1, $2, $3, $4, FALSE, TRUE)`,
        [`ailog_${crypto.randomBytes(6).toString("hex")}`, businessId, conversationId, messageText],
      );
      return res.json({
        ok: true,
        replyText: "عذراً، المساعد الذكي للقراءة فقط ولا يمكنه تعديل النقاط أو اعتماد الفواتير.",
        handedOff: false,
        refusedMutation: true,
      });
    }

    if (requestHuman) {
      await pool.query(
        `INSERT INTO kyan_ai_logs (id, business_id, conversation_id, question, handed_off, refused_mutation) VALUES ($1, $2, $3, $4, TRUE, FALSE)`,
        [`ailog_${crypto.randomBytes(6).toString("hex")}`, businessId, conversationId, messageText],
      );
      return res.json({
        ok: true,
        replyText: "تم تحويل محادثتك إلى موظف خدمة العملاء مع كامل السياق.",
        handedOff: true,
      });
    }

    const { rows: docs } = await pool.query(
      `SELECT title, content FROM kyan_ai_knowledge_base WHERE business_id = $1`,
      [businessId],
    );
    const words = messageText.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    const matched = docs.find((d) => words.some((w) => `${d.title} ${d.content}`.toLowerCase().includes(w)));
    const handedOff = !matched;

    await pool.query(
      `INSERT INTO kyan_ai_logs (id, business_id, conversation_id, question, handed_off, refused_mutation) VALUES ($1, $2, $3, $4, $5, FALSE)`,
      [`ailog_${crypto.randomBytes(6).toString("hex")}`, businessId, conversationId, messageText, handedOff],
    );

    res.json({
      ok: true,
      replyText: matched
        ? `${matched.title}: ${matched.content}`
        : "لم أجد إجابة مؤكدة في قاعدة معرفة المنشأة، تم تحويلك لموظف الدعم.",
      handedOff,
      assistantName: "Kyan Assistant",
    });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/ai/analytics", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE handed_off)::int AS handoffs,
              COUNT(*) FILTER (WHERE refused_mutation)::int AS refused_mutations
       FROM kyan_ai_logs WHERE business_id = $1`,
      [req.params.businessId],
    );
    res.json({ ok: true, analytics: rows[0] || { total: 0, handoffs: 0, refused_mutations: 0 } });
  } catch (err) {
    next(err);
  }
});

router.post("/establishments/:businessId/workflows/dispatch", ...requireStaffBusiness, async (req, res, next) => {
  try {
    const triggerEvent = String(req.body?.triggerEvent || "VisitRecorded");
    const { rows } = await pool.query(
      `SELECT * FROM kyan_workflows WHERE business_id = $1 AND trigger_event = $2 AND active = TRUE`,
      [req.params.businessId, triggerEvent],
    );
    await writeAudit(req.params.businessId, "workflow_engine", "workflow_dispatched", { triggerEvent, matchedCount: rows.length });
    res.json({ ok: true, dispatchedTasks: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/platform/policies", ...requireSuperAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM kyan_platform_policies ORDER BY updated_at DESC LIMIT 1`);
    res.json({ ok: true, policy: rows[0] || { id: "default", grace_period_days: 7, retention_days: 365 } });
  } catch (err) {
    next(err);
  }
});

router.post("/platform/policies", ...requireSuperAdmin, async (req, res, next) => {
  try {
    const grace = Number(req.body?.gracePeriodDays ?? 7);
    const retention = Number(req.body?.retentionDays ?? 365);
    const { rows } = await pool.query(
      `INSERT INTO kyan_platform_policies (id, grace_period_days, retention_days, updated_by)
       VALUES ('default', $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET grace_period_days = EXCLUDED.grace_period_days, retention_days = EXCLUDED.retention_days, updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING *`,
      [grace, retention, String(req.body?.actorId || "super_admin")],
    );
    res.json({ ok: true, policy: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/platform/targetable-establishments", ...requireSuperAdmin, async (_req, res, next) => {
  try {
    const { Establishment } = require("../models");
    const all = await Establishment.find().lean();
    const targetable = all.filter(
      (e) => !e.healthDataIsolated && e.sector !== "Clinics" && e.sector !== "Pharmacies",
    );
    res.json({
      ok: true,
      excludedSectors: ["Clinics", "Pharmacies"],
      targetableCount: targetable.length,
      establishments: targetable.map((e) => ({ id: e._id, name: e.name, sector: e.sector || "Restaurants" })),
    });
  } catch (err) {
    next(err);
  }
});

async function sendPlatformCampaignPush(campaign) {
  try {
    const pushService = require("../services/push.service");
    if (!pushService.ensureConfigured()) return 0;
    const { Establishment, Customer, CustomerProfile, Feedback, PushSubscription } = require("../models");

    let estIds = Array.isArray(campaign.target_establishment_ids) ? campaign.target_establishment_ids.map(String) : [];
    const allEsts = await Establishment.find({}).lean();
    const nonHealthEstIds = new Set(
      allEsts
        .filter((e) => !e.healthDataIsolated && e.sector !== "Clinics" && e.sector !== "Pharmacies")
        .map((e) => String(e._id)),
    );
    const targetEstSet = estIds.length > 0
      ? new Set(estIds.filter((id) => nonHealthEstIds.has(id)))
      : nonHealthEstIds;
    if (targetEstSet.size === 0) return 0;

    const targetCustomerIds = Array.isArray(campaign.target_customer_ids) ? campaign.target_customer_ids.map(String) : [];
    const targetTiers = Array.isArray(campaign.target_tiers) ? campaign.target_tiers.map((x) => String(x).toLowerCase()) : [];
    const targetRatings = Array.isArray(campaign.target_ratings) ? campaign.target_ratings.map(Number) : [];
    const targetInterests = Array.isArray(campaign.target_interests) ? campaign.target_interests.map((x) => String(x).toLowerCase()) : [];

    let allowedWaIds = null;
    if (targetCustomerIds.length > 0 || targetTiers.length > 0 || targetRatings.length > 0 || targetInterests.length > 0) {
      const profiles = await CustomerProfile.find({ establishmentId: { $in: [...targetEstSet] } }).lean();
      const feedbacks = targetRatings.length > 0
        ? await Feedback.find({ establishmentId: { $in: [...targetEstSet] }, ratingValue: { $ne: null } }).lean()
        : [];
      const ratingByCust = new Map();
      for (const fb of feedbacks) {
        const k = String(fb.customerId);
        const cur = ratingByCust.get(k) || { sum: 0, count: 0 };
        cur.sum += Number(fb.ratingValue);
        cur.count += 1;
        ratingByCust.set(k, cur);
      }

      const matchingCustomerIds = new Set();
      for (const p of profiles) {
        const cid = String(p.customerId);
        if (targetCustomerIds.length > 0 && !targetCustomerIds.includes(cid)) continue;
        if (targetTiers.length > 0) {
          const tiers = [p.activityTier, p.segment, p.tier].filter(Boolean).map((x) => String(x).toLowerCase());
          if (!tiers.some((t) => targetTiers.includes(t))) continue;
        }
        if (targetInterests.length > 0) {
          const behaviors = [p.recencyStatus, p.activityTier, p.segment].filter(Boolean).map((x) => String(x).toLowerCase());
          if (!behaviors.some((b) => targetInterests.includes(b))) continue;
        }
        if (targetRatings.length > 0) {
          const r = ratingByCust.get(cid);
          const avg = r && r.count > 0 ? Math.round(r.sum / r.count) : null;
          if (!avg || !targetRatings.includes(avg)) continue;
        }
        matchingCustomerIds.add(cid);
      }
      if (targetCustomerIds.length > 0) {
        for (const cid of targetCustomerIds) {
          if (profiles.some((p) => String(p.customerId) === cid)) matchingCustomerIds.add(cid);
        }
      }
      if (matchingCustomerIds.size === 0) return 0;
      const customers = await Customer.find({ _id: { $in: [...matchingCustomerIds] } }).lean();
      allowedWaIds = new Set();
      for (const c of customers) {
        if (c.waId) allowedWaIds.add(String(c.waId));
        if (c.phone) allowedWaIds.add(`web_${c.phone}@webchat`);
      }
      if (allowedWaIds.size === 0) return 0;
    }

    const bodyParts = [
      campaign.discount_label,
      campaign.source_location ? `المكان: ${campaign.source_location}` : "",
      campaign.promo_code ? `كود الخصم: ${campaign.promo_code}` : "",
    ].filter(Boolean);
    const payload = {
      title: campaign.title,
      body: bodyParts.join(" · ") || campaign.description || "عرض جديد من المنصة",
    };

    let totalSent = 0;
    const waIdList = allowedWaIds ? [...allowedWaIds] : null;
    for (const estId of targetEstSet) {
      if (waIdList) {
        totalSent += await pushService.sendPushToEstablishment(estId, payload, waIdList);
      } else {
        const subs = await PushSubscription.find({ establishmentId: estId }).lean();
        if (subs.length > 0) {
          totalSent += await pushService.sendPushToEstablishment(estId, payload);
        }
      }
    }
    return totalSent;
  } catch (err) {
    console.error("Platform campaign push error:", err.message);
    return 0;
  }
}

router.get("/platform/establishments/:establishmentId/customers", ...requireSuperAdmin, async (req, res, next) => {
  try {
    const { CustomerProfile, Customer, Feedback } = require("../models");
    const { establishmentId } = req.params;
    const [profiles, feedbacks] = await Promise.all([
      CustomerProfile.find({ establishmentId }).lean(),
      Feedback.find({ establishmentId, ratingValue: { $ne: null } }).lean(),
    ]);
    const custIds = [...new Set(profiles.map((p) => String(p.customerId)).filter(Boolean))];
    const customers = custIds.length > 0 ? await Customer.find({ _id: { $in: custIds } }).lean() : [];
    const custMap = new Map(customers.map((c) => [String(c._id), c]));

    const ratingMap = new Map();
    for (const fb of feedbacks) {
      const k = String(fb.customerId);
      const cur = ratingMap.get(k) || { sum: 0, count: 0 };
      cur.sum += Number(fb.ratingValue);
      cur.count += 1;
      ratingMap.set(k, cur);
    }

    const result = profiles.map((p) => {
      const c = custMap.get(String(p.customerId)) || {};
      const r = ratingMap.get(String(p.customerId));
      return {
        customerId: String(p.customerId),
        name: c.name || "عميل",
        phone: c.phone || "",
        waId: c.waId || "",
        activityTier: p.activityTier || "new",
        recencyStatus: p.recencyStatus || "normal",
        segment: p.segment || "new",
        tier: p.tier || null,
        visitsCount: p.visitsCount || 0,
        rating: r && r.count > 0 ? Math.round(r.sum / r.count) : null,
      };
    });
    res.json({ ok: true, customers: result });
  } catch (err) {
    next(err);
  }
});

router.get("/platform/campaigns", ...requireSuperAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.*,
             COALESCE(COUNT(r.id), 0)::int AS redemptions_count,
             COALESCE(SUM(r.commission_earned), 0)::numeric AS total_commission_earned
      FROM kyan_platform_campaigns c
      LEFT JOIN kyan_platform_campaign_redemptions r ON r.campaign_id = c.id
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `);
    res.json({ ok: true, campaigns: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/platform/campaigns", ...requireSuperAdmin, async (req, res, next) => {
  try {
    const id = `pcamp_${crypto.randomBytes(6).toString("hex")}`;
    const title = String(req.body?.title || "").trim();
    if (!title) return res.status(400).json({ ok: false, error: "Campaign title is required" });
    const placementType = req.body?.placementType === "Sponsored" ? "Sponsored" : "Organic";
    const targetEstablishmentIds = Array.isArray(req.body?.targetEstablishmentIds) ? req.body.targetEstablishmentIds : [];
    const targetInterests = Array.isArray(req.body?.targetInterests) ? req.body.targetInterests : [];
    const targetTiers = Array.isArray(req.body?.targetTiers) ? req.body.targetTiers : [];
    const targetRatings = Array.isArray(req.body?.targetRatings) ? req.body.targetRatings.map(Number).filter((n) => n >= 1 && n <= 5) : [];
    const targetCustomerIds = Array.isArray(req.body?.targetCustomerIds) ? req.body.targetCustomerIds.map(String) : [];
    const expiresAt = req.body?.expiresAt ? new Date(req.body.expiresAt).toISOString() : null;
    const { rows } = await pool.query(
      `INSERT INTO kyan_platform_campaigns
        (id, title, description, product_name, merchant_name, discount_label, commission_percent, placement_type, promo_code,
         image_url, source_location, expires_at, target_establishment_ids, target_interests, target_tiers, target_ratings, target_customer_ids, excludes_health_data, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15::jsonb, $16::jsonb, $17::jsonb, TRUE, TRUE) RETURNING *`,
      [
        id,
        title,
        String(req.body?.description || ""),
        String(req.body?.productName || ""),
        String(req.body?.merchantName || ""),
        String(req.body?.discountLabel || ""),
        Number(req.body?.commissionPercent ?? 10),
        placementType,
        req.body?.promoCode ? String(req.body.promoCode) : null,
        req.body?.imageUrl ? String(req.body.imageUrl) : null,
        String(req.body?.sourceLocation || ""),
        expiresAt,
        JSON.stringify(targetEstablishmentIds),
        JSON.stringify(targetInterests),
        JSON.stringify(targetTiers),
        JSON.stringify(targetRatings),
        JSON.stringify(targetCustomerIds),
      ],
    );
    const campaign = rows[0];
    const pushSentCount = await sendPlatformCampaignPush(campaign);
    res.status(201).json({ ok: true, campaign: { ...campaign, redemptions_count: 0, total_commission_earned: 0 }, pushSentCount });
  } catch (err) {
    next(err);
  }
});

router.post("/platform/campaigns/:id/claim", async (req, res, next) => {
  try {
    const { rows: camps } = await pool.query(`SELECT * FROM kyan_platform_campaigns WHERE id = $1 AND active = TRUE`, [req.params.id]);
    const camp = camps[0];
    if (!camp) return res.status(404).json({ ok: false, error: "Campaign not found or inactive" });
    const businessId = String(req.body?.businessId || "biz-a");
    const customerId = String(req.body?.customerId || "guest");
    const orderAmount = Math.max(0, Number(req.body?.orderAmount ?? 100));
    const commissionEarned = Number(((orderAmount * Number(camp.commission_percent || 0)) / 100).toFixed(2));
    const redemptionId = `pred_${crypto.randomBytes(6).toString("hex")}`;
    const { rows } = await pool.query(
      `INSERT INTO kyan_platform_campaign_redemptions (id, campaign_id, business_id, customer_id, promo_code, order_amount, commission_earned)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [redemptionId, camp.id, businessId, customerId, camp.promo_code || camp.id, orderAmount, commissionEarned],
    );
    res.status(201).json({ ok: true, redemption: rows[0], promoCode: camp.promo_code });
  } catch (err) {
    next(err);
  }
});

router.patch("/platform/campaigns/:id", ...requireSuperAdmin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const expiresAt = b.expiresAt === undefined ? undefined : b.expiresAt ? new Date(b.expiresAt).toISOString() : null;
    const { rows } = await pool.query(
      `UPDATE kyan_platform_campaigns SET
        title = COALESCE($2, title),
        description = COALESCE($3, description),
        product_name = COALESCE($4, product_name),
        merchant_name = COALESCE($5, merchant_name),
        discount_label = COALESCE($6, discount_label),
        commission_percent = COALESCE($7, commission_percent),
        placement_type = COALESCE($8, placement_type),
        promo_code = CASE WHEN $9::boolean THEN $10 ELSE promo_code END,
        image_url = CASE WHEN $11::boolean THEN $12 ELSE image_url END,
        source_location = COALESCE($13, source_location),
        expires_at = CASE WHEN $14::boolean THEN $15::timestamptz ELSE expires_at END,
        target_establishment_ids = COALESCE($16::jsonb, target_establishment_ids),
        target_interests = COALESCE($17::jsonb, target_interests),
        target_tiers = COALESCE($18::jsonb, target_tiers),
        target_ratings = COALESCE($19::jsonb, target_ratings),
        target_customer_ids = COALESCE($20::jsonb, target_customer_ids),
        active = COALESCE($21, active)
      WHERE id = $1 RETURNING *`,
      [
        req.params.id,
        b.title !== undefined ? String(b.title).trim() : null,
        b.description !== undefined ? String(b.description) : null,
        b.productName !== undefined ? String(b.productName) : null,
        b.merchantName !== undefined ? String(b.merchantName) : null,
        b.discountLabel !== undefined ? String(b.discountLabel) : null,
        b.commissionPercent !== undefined ? Number(b.commissionPercent) : null,
        b.placementType !== undefined ? (b.placementType === "Sponsored" ? "Sponsored" : "Organic") : null,
        b.promoCode !== undefined,
        b.promoCode ? String(b.promoCode) : null,
        b.imageUrl !== undefined,
        b.imageUrl ? String(b.imageUrl) : null,
        b.sourceLocation !== undefined ? String(b.sourceLocation) : null,
        expiresAt !== undefined,
        expiresAt === undefined ? null : expiresAt,
        Array.isArray(b.targetEstablishmentIds) ? JSON.stringify(b.targetEstablishmentIds) : null,
        Array.isArray(b.targetInterests) ? JSON.stringify(b.targetInterests) : null,
        Array.isArray(b.targetTiers) ? JSON.stringify(b.targetTiers) : null,
        Array.isArray(b.targetRatings) ? JSON.stringify(b.targetRatings.map(Number)) : null,
        Array.isArray(b.targetCustomerIds) ? JSON.stringify(b.targetCustomerIds.map(String)) : null,
        b.active !== undefined ? Boolean(b.active) : null,
      ],
    );
    if (!rows[0]) return res.status(404).json({ ok: false, error: "Campaign not found" });
    res.json({ ok: true, campaign: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete("/platform/campaigns/:id", ...requireSuperAdmin, async (req, res, next) => {
  try {
    await pool.query(`DELETE FROM kyan_platform_campaign_redemptions WHERE campaign_id = $1`, [req.params.id]);
    const { rows } = await pool.query(`DELETE FROM kyan_platform_campaigns WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ ok: false, error: "Campaign not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/establishments/:businessId/platform-campaigns", async (req, res, next) => {
  try {
    const { Establishment, CustomerProfile, Feedback } = require("../models");
    const { businessId } = req.params;
    const customerInterest = String(req.query?.interest || "").trim().toLowerCase();
    const customerId = req.query?.customerId ? String(req.query.customerId) : null;
    const est = await Establishment.findOne({ $or: [{ _id: businessId }, { slug: businessId }] }).lean();
    const isHealthIsolated = Boolean(est && (est.healthDataIsolated || est.sector === "Clinics" || est.sector === "Pharmacies"));
    if (isHealthIsolated) {
      return res.json({ ok: true, healthExcluded: true, campaigns: [] });
    }
    const { rows } = await pool.query(
      `SELECT * FROM kyan_platform_campaigns
       WHERE active = TRUE AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC`,
    );
    const estId = est ? String(est._id) : businessId;
    const estSlug = est ? String(est.slug) : businessId;
    const estSector = String(est?.sector || "Restaurants").toLowerCase();

    let custProfile = null;
    let custAvgRating = null;
    if (customerId && est) {
      const [profile, feedbacks] = await Promise.all([
        CustomerProfile.findOne({ establishmentId: est._id, customerId }).lean(),
        Feedback.find({ establishmentId: est._id, customerId, ratingValue: { $ne: null } }).lean(),
      ]);
      custProfile = profile;
      if (feedbacks.length > 0) {
        const sum = feedbacks.reduce((s, f) => s + Number(f.ratingValue), 0);
        custAvgRating = Math.round(sum / feedbacks.length);
      }
    }

    const filtered = rows
      .filter((c) => {
        const targets = Array.isArray(c.target_establishment_ids) ? c.target_establishment_ids : [];
        if (targets.length > 0 && !targets.includes(estId) && !targets.includes(estSlug) && !targets.includes(businessId)) {
          return false;
        }
        const targetCusts = Array.isArray(c.target_customer_ids) ? c.target_customer_ids.map(String) : [];
        if (targetCusts.length > 0) {
          if (!customerId || !targetCusts.includes(customerId)) return false;
        }
        const targetTiers = Array.isArray(c.target_tiers) ? c.target_tiers.map((x) => String(x).toLowerCase()) : [];
        if (targetTiers.length > 0) {
          if (!custProfile) return false;
          const custTiers = [custProfile.activityTier, custProfile.segment, custProfile.tier].filter(Boolean).map((x) => String(x).toLowerCase());
          if (!custTiers.some((t) => targetTiers.includes(t))) return false;
        }
        const targetRatings = Array.isArray(c.target_ratings) ? c.target_ratings.map(Number) : [];
        if (targetRatings.length > 0) {
          if (!custAvgRating || !targetRatings.includes(custAvgRating)) return false;
        }
        const interests = Array.isArray(c.target_interests) ? c.target_interests.map((x) => String(x).toLowerCase()) : [];
        if (interests.length > 0) {
          const custBehaviors = custProfile
            ? [custProfile.recencyStatus, custProfile.activityTier, custProfile.segment].filter(Boolean).map((x) => String(x).toLowerCase())
            : [];
          if (customerInterest && (interests.includes(customerInterest) || interests.includes(estSector))) return true;
          if (custBehaviors.some((b) => interests.includes(b))) return true;
          if (interests.includes(estSector)) return true;
          if (customerInterest || custProfile) return false;
        }
        return true;
      })
      .map(({ commission_percent, ...publicCampaign }) => publicCampaign);
    res.json({ ok: true, healthExcluded: false, campaigns: filtered });
  } catch (err) {
    next(err);
  }
});

router.get("/platform/commissions", ...requireSuperAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM kyan_commission_rules ORDER BY updated_at DESC`);
    res.json({ ok: true, rules: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/platform/commissions", ...requireSuperAdmin, async (req, res, next) => {
  try {
    const id = `comm_${crypto.randomBytes(6).toString("hex")}`;
    const { rows } = await pool.query(
      `INSERT INTO kyan_commission_rules (id, transaction_type, rate_percent, active)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, String(req.body?.transactionType || "SponsoredOffer"), Number(req.body?.ratePercent || 10), req.body?.active !== false],
    );
    res.status(201).json({ ok: true, rule: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
