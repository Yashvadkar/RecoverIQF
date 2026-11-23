
-- RecoverIQ: Migration 015F preparation
-- Inspect promise, dispute and escalation security

-- 1. Table columns
SELECT
    'COLUMNS' AS check_type,
    table_name AS item,
    column_name || ' | ' || data_type AS details
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )

UNION ALL

-- 2. RLS status
SELECT
    'RLS_STATUS',
    tablename,
    'RLS enabled: ' || rowsecurity::text
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )

UNION ALL

-- 3. Existing policies
SELECT
    'POLICY',
    tablename,
    policyname || ' | ' || cmd || ' | ' || roles::text
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )

UNION ALL

-- 4. Existing table-level privileges
SELECT
    'TABLE_PRIVILEGE',
    table_name,
    grantee || ' | ' || privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')

UNION ALL

-- 5. Existing column-level privileges
SELECT
    'COLUMN_PRIVILEGE',
    table_name,
    column_name || ' | ' || grantee || ' | ' || privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')

UNION ALL

-- 6. Existing triggers
SELECT
    'TRIGGER',
    c.relname,
    t.tgname || ' | ' ||
    p.proname || ' | enabled: ' ||
    t.tgenabled::text
FROM pg_trigger t
JOIN pg_class c
    ON c.oid = t.tgrelid
JOIN pg_namespace n
    ON n.oid = c.relnamespace
JOIN pg_proc p
    ON p.oid = t.tgfoid
WHERE n.nspname = 'public'
  AND c.relname IN (
      'payment_promises',
      'promise_events',
      'disputes',
      'dispute_events',
      'escalations',
      'escalation_events'
  )
  AND NOT t.tgisinternal

ORDER BY check_type, item, details;
