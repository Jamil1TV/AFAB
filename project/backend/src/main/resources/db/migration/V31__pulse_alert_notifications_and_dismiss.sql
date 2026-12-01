-- ═══════════════════════════════════════════════════════════════════
-- AFAB — Flyway V31: Pulse High-Alert Notification Tracking & Dismiss
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE ai_insights
    ADD COLUMN IF NOT EXISTS notified_evidence_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS notified_at            TIMESTAMPTZ;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS title_ar     VARCHAR(255),
    ADD COLUMN IF NOT EXISTS message_ar   TEXT,
    ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notifications_user_active
    ON notifications (user_id, dismissed_at, read_at, created_at DESC);
