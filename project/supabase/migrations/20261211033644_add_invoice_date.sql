/*
# Add bill date to invoices (custom / historic invoicing)

1. Purpose
- Lets the user raise a bill with a custom date — including past dates — so
  older sales can be entered into the POS with the day they actually happened.

2. Modified tables
- `invoices`: new column `invoice_date` (date, not null, defaults to today).
  Existing bills keep their original day: the column is backfilled from each
  row's `created_at`.

3. Security
- No policy changes; the column rides the table's existing row level security.

4. Notes
- Additive only; nothing is dropped or renamed.
*/

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_date date NOT NULL DEFAULT current_date;

UPDATE invoices SET invoice_date = (created_at AT TIME ZONE 'UTC')::date WHERE invoice_date = current_date AND created_at::date < current_date;

CREATE INDEX IF NOT EXISTS invoices_invoice_date_idx ON invoices (invoice_date DESC);
