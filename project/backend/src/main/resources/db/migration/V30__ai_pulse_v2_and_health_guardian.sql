-- ═══════════════════════════════════════════════════════════════════
-- AFAB — Flyway V30: AFAB Pulse v2 Persistent Insights & Feedback Loop
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ai_insights (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id           UUID         NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    fingerprint           VARCHAR(160) NOT NULL,
    evidence_hash         VARCHAR(64)  NOT NULL,
    kind                  VARCHAR(48)  NOT NULL,
    severity              VARCHAR(16)  NOT NULL,
    title                 VARCHAR(255) NOT NULL,
    summary               TEXT         NOT NULL,
    period_from           DATE,
    period_to             DATE,
    period_incomplete     BOOLEAN      NOT NULL DEFAULT FALSE,
    metric_value          NUMERIC(19, 4),
    currency              VARCHAR(10),
    calculation_method    VARCHAR(64)  NOT NULL,
    calculation_json      TEXT         NOT NULL DEFAULT '{}',
    evidence_json         TEXT         NOT NULL DEFAULT '[]',
    evidence_strength     VARCHAR(16)  NOT NULL DEFAULT 'MEDIUM',
    data_coverage         VARCHAR(32)  NOT NULL DEFAULT 'FULL_LEDGER',
    recommended_next_step VARCHAR(255),
    action_label          VARCHAR(80),
    copilot_prompt        TEXT,
    href                  VARCHAR(255),
    analysis_version      VARCHAR(24)  NOT NULL DEFAULT 'pulse-v2.0',
    status                VARCHAR(24)  NOT NULL DEFAULT 'ACTIVE',
    snoozed_until         TIMESTAMPTZ,
    expires_at            TIMESTAMPTZ,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_insights_biz_fp UNIQUE (business_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_ai_insights_biz_status
    ON ai_insights (business_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_insight_feedback (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id   UUID        NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    insight_id    UUID        NOT NULL REFERENCES ai_insights(id) ON DELETE CASCADE,
    user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feedback_type VARCHAR(32) NOT NULL,
    note          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_insight_feedback_biz_insight
    ON ai_insight_feedback (business_id, insight_id, created_at DESC);
