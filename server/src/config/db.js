const { Pool } = require("pg");

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:1234@localhost:5432/kyan_lota";

const isLocalDb = /@(localhost|127\.0\.0\.1)(:|\/|$)/i.test(DATABASE_URL);
const useSsl =
  process.env.PGSSLMODE === "require" ||
  (!isLocalDb && (process.env.NODE_ENV === "production" || /render\.com/i.test(DATABASE_URL)));

const pool = new Pool({
  connectionString: DATABASE_URL,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  max: Number(process.env.PG_MAX_POOL_SIZE) || 25,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

const createdTables = new Set();
const pendingTables = new Map();

async function ensureCollectionTable(tableName) {
  if (createdTables.has(tableName)) return;
  if (pendingTables.has(tableName)) return pendingTables.get(tableName);
  const safe = tableName.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase();
  const promise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "${safe}" (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS "idx_${safe}_data_gin" ON "${safe}" USING GIN (data);
    `);
    createdTables.add(tableName);
  })();
  pendingTables.set(tableName, promise);
  try {
    await promise;
  } finally {
    pendingTables.delete(tableName);
  }
}

async function ensureKyanFeatureTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kyan_otp_challenges (
      id TEXT PRIMARY KEY,
      phone_e164 TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      verified BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_custom_roles (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
      allowed_branch_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_custom BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_dynamic_qrs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      level TEXT NOT NULL,
      branch_id TEXT,
      target_route TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      cooldown_minutes INTEGER NOT NULL DEFAULT 60,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_point_batches (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      total_points INTEGER NOT NULL,
      remaining_points INTEGER NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      source TEXT NOT NULL DEFAULT 'purchase',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_invoice_submissions (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      declared_amount NUMERIC NOT NULL,
      currency_code TEXT NOT NULL DEFAULT 'ILS',
      file_name TEXT NOT NULL,
      ocr_confidence NUMERIC NOT NULL DEFAULT 0.9,
      flags JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL DEFAULT 'PendingReview',
      reviewed_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_ai_knowledge_base (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_platform_policies (
      id TEXT PRIMARY KEY,
      grace_period_days INTEGER NOT NULL DEFAULT 7,
      retention_days INTEGER NOT NULL DEFAULT 365,
      updated_by TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_commission_rules (
      id TEXT PRIMARY KEY,
      transaction_type TEXT NOT NULL,
      rate_percent NUMERIC NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_workflows (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      task_type TEXT NOT NULL,
      delay_minutes INTEGER NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_qr_visits (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      qr_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      points_awarded INTEGER NOT NULL DEFAULT 0,
      visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_audit_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_ai_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      question TEXT NOT NULL,
      handed_off BOOLEAN NOT NULL DEFAULT FALSE,
      refused_mutation BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_platform_campaigns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      product_name TEXT NOT NULL DEFAULT '',
      merchant_name TEXT NOT NULL DEFAULT '',
      discount_label TEXT NOT NULL DEFAULT '',
      commission_percent NUMERIC NOT NULL DEFAULT 10,
      placement_type TEXT NOT NULL DEFAULT 'Organic',
      promo_code TEXT,
      excludes_health_data BOOLEAN NOT NULL DEFAULT TRUE,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS product_name TEXT NOT NULL DEFAULT '';
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS merchant_name TEXT NOT NULL DEFAULT '';
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS discount_label TEXT NOT NULL DEFAULT '';
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS commission_percent NUMERIC NOT NULL DEFAULT 10;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS image_url TEXT;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS source_location TEXT NOT NULL DEFAULT '';
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS target_establishment_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS target_interests JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS target_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS target_ratings JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE kyan_platform_campaigns ADD COLUMN IF NOT EXISTS target_customer_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
    CREATE TABLE IF NOT EXISTS kyan_platform_campaign_redemptions (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      promo_code TEXT NOT NULL,
      order_amount NUMERIC NOT NULL DEFAULT 0,
      commission_earned NUMERIC NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_subscription_plans (
      tier TEXT PRIMARY KEY,
      max_branches INTEGER NOT NULL,
      max_monthly_campaigns INTEGER NOT NULL,
      price_amount NUMERIC NOT NULL DEFAULT 0,
      currency_code TEXT NOT NULL DEFAULT 'ILS'
    );
    CREATE TABLE IF NOT EXISTS kyan_subscriptions (
      business_id TEXT PRIMARY KEY,
      plan_tier TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      payment_method TEXT NOT NULL DEFAULT 'ManualAdminApproved',
      current_period_start TIMESTAMPTZ NOT NULL,
      current_period_end TIMESTAMPTZ NOT NULL,
      grace_ends_at TIMESTAMPTZ,
      suspended_at TIMESTAMPTZ,
      data_retained BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_conversation_ratings (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      customer_id TEXT,
      chat_experience_score INTEGER NOT NULL CHECK (chat_experience_score BETWEEN 1 AND 5),
      staff_service_score INTEGER NOT NULL CHECK (staff_service_score BETWEEN 1 AND 5),
      response_speed_score INTEGER NOT NULL CHECK (response_speed_score BETWEEN 1 AND 5),
      comment TEXT NOT NULL DEFAULT '',
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (business_id, conversation_id)
    );
    CREATE TABLE IF NOT EXISTS kyan_notification_consents (
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      allowed_channels JSONB NOT NULL DEFAULT '[]'::jsonb,
      marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (business_id, customer_id)
    );
    CREATE TABLE IF NOT EXISTS kyan_notification_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT,
      detail TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_kyan_notification_logs_business ON kyan_notification_logs (business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_kyan_notification_logs_idem ON kyan_notification_logs (business_id, customer_id, channel, idempotency_key);
    CREATE TABLE IF NOT EXISTS kyan_loyalty_tiers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      min_visits INTEGER NOT NULL DEFAULT 0,
      min_total_points INTEGER NOT NULL DEFAULT 0,
      rank_order INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_kyan_loyalty_tiers_business ON kyan_loyalty_tiers (business_id, rank_order);
    CREATE TABLE IF NOT EXISTS kyan_reward_codes (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      reward_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      code TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'DigitalCoupon',
      points_deducted INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      redeemed_at TIMESTAMPTZ,
      redeemed_by_staff_id TEXT,
      redeemed_branch_id TEXT,
      refunded BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_kyan_reward_codes_code ON kyan_reward_codes (business_id, code);
    CREATE INDEX IF NOT EXISTS idx_kyan_reward_codes_status ON kyan_reward_codes (business_id, status, expires_at);
    CREATE TABLE IF NOT EXISTS kyan_reward_policies (
      business_id TEXT PRIMARY KEY,
      expired_policy TEXT NOT NULL DEFAULT 'KeepDeducted',
      default_ttl_minutes INTEGER NOT NULL DEFAULT 1440,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kyan_pwa_handoffs (
      token TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      establishment_slug TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function connectDB() {
  try {
    const res = await pool.query("SELECT current_database() AS db");
    await ensureKyanFeatureTables();
    console.log(`PostgreSQL connected: ${res.rows[0].db}`);
  } catch (err) {
    console.error("PostgreSQL connection error:", err.message || err.code || err);
    process.exit(1);
  }
}

module.exports = connectDB;
module.exports.pool = pool;
module.exports.ensureCollectionTable = ensureCollectionTable;
