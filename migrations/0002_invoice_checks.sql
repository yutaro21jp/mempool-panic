ALTER TABLE invoices ADD COLUMN last_checked_at INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS invoice_reconciliation ON invoices(status,last_checked_at,created_at);
