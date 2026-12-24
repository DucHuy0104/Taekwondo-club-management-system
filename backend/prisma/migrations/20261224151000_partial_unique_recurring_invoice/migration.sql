-- GAP-02: Replace overly broad unique constraint on invoices that blocked
-- multiple one_off invoices in the same month and blocked re-issuing a
-- recurring invoice after voiding one.
DROP INDEX IF EXISTS "invoices_student_id_invoice_type_billing_period_key";

-- Enforce BR-02: at most one non-void recurring invoice per (student_id, billing_period)
CREATE UNIQUE INDEX "invoices_active_recurring_student_period_key"
ON "invoices"("student_id", "billing_period")
WHERE "invoice_type" = 'recurring' AND "status" <> 'void';

-- Supporting lookup index matching Prisma @@index([studentId, invoiceType, billingPeriod])
CREATE INDEX IF NOT EXISTS "invoices_student_id_invoice_type_billing_period_idx"
ON "invoices"("student_id", "invoice_type", "billing_period");
