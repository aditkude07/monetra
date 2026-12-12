-- Monetra Phase 3 Migration: Atomic Financial RPCs & Workspace Snapshot Store
-- Ensures critical multi-record mutations (invoice payment recording and dual-account transfers)
-- execute inside a single PostgreSQL transaction with row-level locking and ownership validation.

-- 1. Workspace Snapshot table (used by preliminary adapter when operating in snapshot sync mode)
CREATE TABLE IF NOT EXISTS public.workspace_snapshots (
  workspace_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.workspace_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace_snapshots_owner_policy" ON public.workspace_snapshots;
CREATE POLICY "workspace_snapshots_owner_policy" ON public.workspace_snapshots
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 2. Atomic Invoice Payment Recording RPC
-- Locks invoice row FOR UPDATE, verifies ownership, prevents draft/cancelled/overpayment/duplicate references,
-- inserts linked income transaction + invoice_payments record atomically.
CREATE OR REPLACE FUNCTION public.record_invoice_payment(
  p_invoice_id UUID,
  p_payment_date DATE,
  p_amount_minor BIGINT,
  p_account_id UUID,
  p_reference TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_invoice public.invoices%ROWTYPE;
  v_account public.accounts%ROWTYPE;
  v_subtotal BIGINT := 0;
  v_taxable BIGINT := 0;
  v_tax BIGINT := 0;
  v_total BIGINT := 0;
  v_paid BIGINT := 0;
  v_outstanding BIGINT := 0;
  v_tx_id UUID;
  v_pay_id UUID;
  v_ref TEXT := BTRIM(COALESCE(p_reference, ''));
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  IF CHAR_LENGTH(v_ref) < 2 THEN
    RAISE EXCEPTION 'A unique payment reference is required.';
  END IF;

  -- Lock invoice row and verify workspace ownership via auth.uid()
  SELECT i.* INTO v_invoice
  FROM public.invoices i
  JOIN public.workspaces w ON w.id = i.workspace_id
  WHERE i.id = p_invoice_id AND w.owner_id = auth.uid()
  FOR UPDATE OF i;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found or access denied.';
  END IF;

  IF v_invoice.is_cancelled THEN
    RAISE EXCEPTION 'Cannot record payment on a cancelled invoice.';
  END IF;

  IF v_invoice.is_draft THEN
    RAISE EXCEPTION 'Finalize draft invoice before recording payment.';
  END IF;

  -- Verify destination account belongs to the same workspace
  SELECT a.* INTO v_account
  FROM public.accounts a
  WHERE a.id = p_account_id AND a.workspace_id = v_invoice.workspace_id AND a.is_archived = FALSE
  FOR UPDATE OF a;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Destination account not found, archived, or belongs to another workspace.';
  END IF;

  -- Check duplicate reference on this invoice
  IF EXISTS (
    SELECT 1 FROM public.invoice_payments ip
    WHERE ip.invoice_id = p_invoice_id AND LOWER(ip.reference) = LOWER(v_ref)
  ) THEN
    RAISE EXCEPTION 'Duplicate payment reference "%" on this invoice.', v_ref;
  END IF;

  -- Recompute authoritative invoice total & paid sum
  SELECT COALESCE(SUM(ROUND(li.unit_price_minor * li.quantity)), 0)::BIGINT
  INTO v_subtotal
  FROM public.invoice_line_items li
  WHERE li.invoice_id = p_invoice_id;

  v_taxable := GREATEST(0, v_subtotal - LEAST(v_subtotal, GREATEST(0, v_invoice.discount_minor)));
  v_tax := ROUND(v_taxable * (v_invoice.tax_rate_percent / 100.0))::BIGINT;
  v_total := v_taxable + v_tax;

  SELECT COALESCE(SUM(ip.amount_minor), 0)::BIGINT
  INTO v_paid
  FROM public.invoice_payments ip
  WHERE ip.invoice_id = p_invoice_id;

  v_outstanding := GREATEST(0, v_total - v_paid);

  IF p_amount_minor > v_outstanding THEN
    RAISE EXCEPTION 'Payment (%) exceeds outstanding invoice balance (%).', p_amount_minor, v_outstanding;
  END IF;

  -- Insert linked income transaction first, then payment row
  INSERT INTO public.transactions (
    workspace_id, type, tx_date, description, account_id, currency,
    amount_minor, status, payment_reference, notes, invoice_id
  )
  VALUES (
    v_invoice.workspace_id,
    'income',
    p_payment_date,
    'Payment for ' || v_invoice.invoice_number,
    p_account_id,
    v_invoice.currency,
    p_amount_minor,
    'cleared',
    v_ref,
    p_notes,
    p_invoice_id
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.invoice_payments (
    workspace_id, invoice_id, payment_date, amount_minor,
    account_id, transaction_id, reference, notes
  )
  VALUES (
    v_invoice.workspace_id, p_invoice_id, p_payment_date, p_amount_minor,
    p_account_id, v_tx_id, v_ref, p_notes
  )
  RETURNING id INTO v_pay_id;

  RETURN jsonb_build_object(
    'payment_id', v_pay_id,
    'transaction_id', v_tx_id,
    'remaining_minor', v_outstanding - p_amount_minor
  );
END;
$$;

-- 3. Atomic Account Transfer RPC
-- Locks source & destination accounts in deterministic UUID order to prevent deadlocks,
-- validates workspace ownership, preserves currency, and creates a revenue/expense-neutral transfer.
CREATE OR REPLACE FUNCTION public.record_account_transfer(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_tx_date DATE,
  p_amount_minor BIGINT,
  p_description TEXT,
  p_reference TEXT DEFAULT NULL,
  p_applied_rate NUMERIC DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_first UUID := LEAST(p_from_account_id, p_to_account_id);
  v_second UUID := GREATEST(p_from_account_id, p_to_account_id);
  v_from public.accounts%ROWTYPE;
  v_to public.accounts%ROWTYPE;
  v_tx_id UUID;
BEGIN
  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must differ.';
  END IF;

  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be positive.';
  END IF;

  -- Deterministic lock ordering prevents deadlocks under concurrent requests
  PERFORM 1 FROM public.accounts a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE a.id IN (v_first, v_second) AND w.owner_id = auth.uid()
  ORDER BY a.id
  FOR UPDATE OF a;

  SELECT * INTO v_from FROM public.accounts a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE a.id = p_from_account_id AND w.owner_id = auth.uid() AND a.is_archived = FALSE;

  SELECT * INTO v_to FROM public.accounts a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE a.id = p_to_account_id AND w.owner_id = auth.uid() AND a.is_archived = FALSE;

  IF v_from.id IS NULL OR v_to.id IS NULL THEN
    RAISE EXCEPTION 'Both accounts must exist, be active, and belong to your workspace.';
  END IF;

  IF v_from.workspace_id <> v_to.workspace_id THEN
    RAISE EXCEPTION 'Cross-workspace transfers are not permitted.';
  END IF;

  INSERT INTO public.transactions (
    workspace_id, type, tx_date, description, account_id, to_account_id,
    currency, amount_minor, applied_exchange_rate, status, payment_reference
  )
  VALUES (
    v_from.workspace_id,
    'transfer',
    p_tx_date,
    COALESCE(NULLIF(BTRIM(p_description), ''), 'Account Transfer'),
    p_from_account_id,
    p_to_account_id,
    v_from.currency,
    p_amount_minor,
    p_applied_rate,
    'cleared',
    NULLIF(BTRIM(COALESCE(p_reference, '')), '')
  )
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;
