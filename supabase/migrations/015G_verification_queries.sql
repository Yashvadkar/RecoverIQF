
-- RecoverIQ: Migration 015G verification

-- ============================================================
-- 1. Verify the three RLS policies
-- Expected: exactly 3 rows
-- ============================================================

SELECT
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
      'offline_sync_batches',
      'offline_actions',
      'sync_conflicts'
  )
ORDER BY tablename, policyname;


-- ============================================================
-- 2. Verify RLS status
-- Expected: 3 rows, all rls_enabled = true
-- ============================================================

SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
      'offline_sync_batches',
      'offline_actions',
      'sync_conflicts'
  )
ORDER BY c.relname;


-- ============================================================
-- 3. Verify table-level privileges
-- Expected: NO ROWS
-- ============================================================

SELECT
    table_name,
    grantee,
    privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
      'offline_sync_batches',
      'offline_actions',
      'sync_conflicts'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY table_name, grantee, privilege_type;


-- ============================================================
-- 4. Verify sensitive column privileges
-- Expected: NO ROWS
-- ============================================================

SELECT
    table_name,
    column_name,
    grantee,
    privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN (
      'offline_sync_batches',
      'offline_actions',
      'sync_conflicts'
  )
  AND column_name IN (
      'failure_summary',
      'payload',
      'server_response',
      'failure_message',
      'client_data',
      'server_data',
      'resolution_strategy',
      'resolution_notes'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY table_name, column_name, grantee;
