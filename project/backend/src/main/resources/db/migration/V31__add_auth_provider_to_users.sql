-- ═══════════════════════════════════════════════════════════════════
-- AFAB — Flyway V31: Add auth_provider to users table for Google OAuth
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(50) DEFAULT 'LOCAL';
