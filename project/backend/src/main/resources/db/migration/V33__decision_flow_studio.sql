-- ═══════════════════════════════════════════════════════════════════════════════
-- AFAB — Flyway V33: Decision Flow Studio (Graphs, Versions, Runs, Traces, Shares)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ai_decision_studios (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id        UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    created_by_user_id UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name               VARCHAR(180)   NOT NULL,
    description        TEXT,
    base_currency      VARCHAR(3)     NOT NULL DEFAULT 'USD',
    source_type        VARCHAR(32)    NOT NULL DEFAULT 'BLANK',
    template_key       VARCHAR(64),
    active_version_id  UUID,
    draft_graph_json   TEXT           NOT NULL DEFAULT '{}',
    draft_version      INTEGER        NOT NULL DEFAULT 1,
    row_version        BIGINT         NOT NULL DEFAULT 0,
    pinned             BOOLEAN        NOT NULL DEFAULT FALSE,
    archived           BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_decision_studios_biz_active
    ON ai_decision_studios (business_id, archived, pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_decision_studio_versions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    studio_id          UUID           NOT NULL REFERENCES ai_decision_studios(id) ON DELETE CASCADE,
    business_id        UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    version_number     INTEGER        NOT NULL,
    schema_version     INTEGER        NOT NULL DEFAULT 1,
    graph_json         TEXT           NOT NULL,
    change_summary     VARCHAR(255),
    created_by_user_id UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_studio_version_num UNIQUE (studio_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_ai_studio_versions_studio
    ON ai_decision_studio_versions (studio_id, business_id, version_number DESC);

CREATE TABLE IF NOT EXISTS ai_decision_studio_runs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    studio_id               UUID           NOT NULL REFERENCES ai_decision_studios(id) ON DELETE CASCADE,
    version_id              UUID           REFERENCES ai_decision_studio_versions(id) ON DELETE SET NULL,
    business_id             UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    triggered_by_user_id    UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    variant_id              VARCHAR(64),
    variant_name            VARCHAR(120),
    status                  VARCHAR(24)    NOT NULL DEFAULT 'QUEUED',
    idempotency_key         VARCHAR(128),
    base_currency           VARCHAR(3)     NOT NULL DEFAULT 'USD',
    horizon_months          INTEGER        NOT NULL DEFAULT 6,
    monte_carlo_seed        BIGINT         NOT NULL DEFAULT 0,
    monte_carlo_paths       INTEGER        NOT NULL DEFAULT 1000,
    snapshot_metadata_json  TEXT           NOT NULL DEFAULT '{}',
    result_summary_json     TEXT           NOT NULL DEFAULT '{}',
    verdict                 VARCHAR(32),
    ending_scenario         NUMERIC(19, 4),
    net_impact              NUMERIC(19, 4),
    deficit_probability_pct NUMERIC(6, 2),
    validation_errors_json  TEXT           NOT NULL DEFAULT '[]',
    error_message           TEXT,
    duration_ms             BIGINT,
    started_at              TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_studio_runs_studio
    ON ai_decision_studio_runs (studio_id, business_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_studio_runs_idempotency
    ON ai_decision_studio_runs (studio_id, business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS ai_decision_studio_node_runs (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id               UUID           NOT NULL REFERENCES ai_decision_studio_runs(id) ON DELETE CASCADE,
    node_id              VARCHAR(64)    NOT NULL,
    node_type            VARCHAR(80)    NOT NULL,
    node_label           VARCHAR(180),
    execution_order      INTEGER        NOT NULL,
    status               VARCHAR(24)    NOT NULL DEFAULT 'SUCCEEDED',
    inputs_summary_json  TEXT           NOT NULL DEFAULT '{}',
    outputs_summary_json TEXT           NOT NULL DEFAULT '{}',
    formula_description  TEXT,
    evidence_json        TEXT           NOT NULL DEFAULT '[]',
    warnings_json        TEXT           NOT NULL DEFAULT '[]',
    error_message        TEXT,
    duration_ms          BIGINT         NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ai_studio_node_runs_run
    ON ai_decision_studio_node_runs (run_id, execution_order ASC);

CREATE TABLE IF NOT EXISTS ai_decision_studio_shares (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    studio_id          UUID           NOT NULL REFERENCES ai_decision_studios(id) ON DELETE CASCADE,
    run_id             UUID           REFERENCES ai_decision_studio_runs(id) ON DELETE SET NULL,
    business_id        UUID           NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    created_by_user_id UUID           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    share_token_hash   VARCHAR(128)   NOT NULL UNIQUE,
    title              VARCHAR(180)   NOT NULL,
    snapshot_json      TEXT           NOT NULL,
    expires_at         TIMESTAMPTZ    NOT NULL,
    revoked            BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_studio_shares_studio
    ON ai_decision_studio_shares (studio_id, business_id, created_at DESC);
