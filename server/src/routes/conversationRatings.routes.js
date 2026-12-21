/**
 * Conversation ratings (Story 10). 
 * - Public: a web-chat customer rates their conversation (3 scores 1-5 + optional comment). One rating per
 *   conversation (re-submitting updates it). The conversation must already exist for that business.
 * - Staff: read ratings and averages for their own business.
 */
const express = require("express");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const { pool } = require("../config/db");
const { WebChatMessage, Customer } = require("../models");
const { protect, allowRoles } = require("../middleware/auth.middleware");
const { resolveTenant } = require("../middleware/tenant.middleware");
const { publicLeadLimiter } = require("../middleware/rateLimit.middleware");
const { getActiveEstablishmentBySlug } = require("../utils/establishmentLookup");

const isScore = (n) => Number.isInteger(n) && n >= 1 && n <= 5;

// ---------- public ----------
const publicRouter = express.Router();

// POST /api/public/conversation-rating/:slug  { waId, chatExperienceScore, staffServiceScore, responseSpeedScore, comment? }
publicRouter.post(
  "/:slug",
  publicLeadLimiter,
  asyncHandler(async (req, res) => {
    const establishment = await getActiveEstablishmentBySlug(req.params.slug);
    if (!establishment) throw new ApiError(404, "المنشأة غير موجودة");
    const businessId = String(establishment._id);

    const waId = String(req.body?.waId || "");
    const chat = Number(req.body?.chatExperienceScore);
    const staff = Number(req.body?.staffServiceScore);
    const speed = Number(req.body?.responseSpeedScore);
    const comment = String(req.body?.comment || "").trim().slice(0, 500);
    if (!waId) throw new ApiError(400, "waId مطلوب");
    if (!isScore(chat) || !isScore(staff) || !isScore(speed)) throw new ApiError(400, "التقييمات يجب أن تكون أعداداً من 1 إلى 5");

    const hasConversation = await WebChatMessage.findOne({ establishmentId: businessId, waId }).select("_id");
    if (!hasConversation) throw new ApiError(404, "المحادثة غير موجودة");
    const customer = await Customer.findOne({ waId }).select("_id");

    await pool.query(
      `INSERT INTO kyan_conversation_ratings
         (id, business_id, conversation_id, customer_id, chat_experience_score, staff_service_score, response_speed_score, comment, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
       ON CONFLICT (business_id, conversation_id) DO UPDATE SET
         chat_experience_score = EXCLUDED.chat_experience_score, staff_service_score = EXCLUDED.staff_service_score,
         response_speed_score = EXCLUDED.response_speed_score, comment = EXCLUDED.comment, submitted_at = NOW()`,
      [`rate_${crypto.randomBytes(8).toString("hex")}`, businessId, waId, customer ? String(customer._id) : null, chat, staff, speed, comment],
    );
    return ApiResponse(res, 201, null, "شكراً لتقييمك");
  }),
);

// ---------- staff ----------
const staffRouter = express.Router();
staffRouter.use(protect, resolveTenant);

// GET /api/conversation-ratings
staffRouter.get(
  "/",
  allowRoles("establishment_admin", "marketing_manager", "employee", "super_admin"),
  asyncHandler(async (req, res) => {
    if (!req.tenantId) throw new ApiError(400, "حدد المنشأة (establishmentId)");
    const businessId = String(req.tenantId);
    const { rows } = await pool.query(
      `SELECT * FROM kyan_conversation_ratings WHERE business_id = $1 ORDER BY submitted_at DESC LIMIT 200`,
      [businessId],
    );
    const { rows: avg } = await pool.query(
      `SELECT COUNT(*)::int AS total,
              ROUND(AVG(chat_experience_score)::numeric, 2) AS chat,
              ROUND(AVG(staff_service_score)::numeric, 2) AS staff,
              ROUND(AVG(response_speed_score)::numeric, 2) AS speed
       FROM kyan_conversation_ratings WHERE business_id = $1`,
      [businessId],
    );
    const a = avg[0];
    return ApiResponse(res, 200, {
      summary: {
        total: a.total,
        chatExperience: a.chat === null ? null : Number(a.chat),
        staffService: a.staff === null ? null : Number(a.staff),
        responseSpeed: a.speed === null ? null : Number(a.speed),
      },
      ratings: rows.map((r) => ({
        id: r.id,
        conversationId: r.conversation_id,
        customerId: r.customer_id,
        chatExperienceScore: r.chat_experience_score,
        staffServiceScore: r.staff_service_score,
        responseSpeedScore: r.response_speed_score,
        comment: r.comment,
        submittedAt: r.submitted_at,
      })),
    });
  }),
);

module.exports = { publicRouter, staffRouter };
