-- ═══════════════════════════════════════════════════════════════════
-- AFAB — Flyway V32: Decision Lab Scenarios, Historical FX Rates & Alerts
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS fx_rate_history (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_date       DATE           NOT NULL,
    base_currency   VARCHAR(3)     NOT NULL,
    target_currency VARCHAR(3)     NOT NULL,
    rate            NUMERIC(19, 6) NOT NULL,
    source          VARCHAR(48)    NOT NULL,
    fetched_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_fx_rate_history_date_pair UNIQUE (rate_date, base_currency, target_currency)
);

CREATE INDEX IF NOT EXISTS idx_fx_rate_history_pair_date
    ON fx_rate_history (base_currency, target_currency, rate_date DESC);

CREATE TABLE IF NOT EXISTS fx_rate_alerts (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id        UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    user_id            UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    base_currency      VARCHAR(3)     NOT NULL,
    target_currency    VARCHAR(3)     NOT NULL,
    alert_type         VARCHAR(32)    NOT NULL,
    threshold_value    NUMERIC(19, 6) NOT NULL,
    notify_email       BOOLEAN        NOT NULL DEFAULT TRUE,
    active             BOOLEAN        NOT NULL DEFAULT TRUE,
    cooldown_hours     INTEGER        NOT NULL DEFAULT 12,
    last_triggered_at  TIMESTAMPTZ,
    last_trigger_value NUMERIC(19, 6),
    notes              VARCHAR(255),
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fx_rate_alerts_biz_active
    ON fx_rate_alerts (business_id, active, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_scenarios (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id             UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    created_by_user_id      UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                    VARCHAR(180)   NOT NULL,
    preset_type             VARCHAR(48)    NOT NULL,
    base_currency           VARCHAR(3)     NOT NULL,
    horizon_months          INTEGER        NOT NULL DEFAULT 6,
    assumptions_json        TEXT           NOT NULL DEFAULT '{}',
    results_json            TEXT           NOT NULL DEFAULT '{}',
    verdict                 VARCHAR(32)    NOT NULL DEFAULT 'AFFORDABLE',
    ending_baseline         NUMERIC(19, 4) NOT NULL DEFAULT 0,
    ending_scenario         NUMERIC(19, 4) NOT NULL DEFAULT 0,
    net_impact              NUMERIC(19, 4) NOT NULL DEFAULT 0,
    lowest_cash_point       NUMERIC(19, 4) NOT NULL DEFAULT 0,
    deficit_probability_pct NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    breakeven_month         INTEGER,
    runway_months           NUMERIC(8, 2),
    baseline_start_ym       VARCHAR(7)     NOT NULL,
    ai_brief_en             TEXT,
    ai_brief_ar             TEXT,
    ai_model                VARCHAR(80),
    pinned                  BOOLEAN        NOT NULL DEFAULT FALSE,
    archived                BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_scenarios_biz_active
    ON ai_scenarios (business_id, archived, pinned DESC, updated_at DESC);
