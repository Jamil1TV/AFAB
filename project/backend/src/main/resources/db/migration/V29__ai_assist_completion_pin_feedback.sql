-- ═══════════════════════════════════════════════════════════════════
-- AFAB — Flyway V29: AI Assist 100% Completion
--        (Pinned Conversations + Message Quality Feedback Columns)
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE ai_conversations
    ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_ai_conversations_biz_user_pin
    ON ai_conversations (business_id, user_id, is_pinned DESC, updated_at DESC)
    WHERE archived_at IS NULL;

ALTER TABLE ai_messages
    ADD COLUMN IF NOT EXISTS feedback_rating VARCHAR(16),
    ADD COLUMN IF NOT EXISTS feedback_reason VARCHAR(40),
    ADD COLUMN IF NOT EXISTS feedback_note   VARCHAR(500),
    ADD COLUMN IF NOT EXISTS feedback_at     TIMESTAMPTZ;
