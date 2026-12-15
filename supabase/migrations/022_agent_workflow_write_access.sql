-- RecoverIQ Milestone 3
-- Grants narrowly scoped write access for follow-up tasks.
-- Borrower notes and contact attempts remain trusted-backend operations.

BEGIN;

-- Follow-up tasks can be created only for an accessible case.
GRANT INSERT (
    org_id,
    case_id,
    assigned_to_agent_profile_id,
    created_by_user_id,
    task_title,
    task_description,
    task_type,
    priority,
    task_status,
    due_at
)
ON public.case_tasks
TO authenticated;

DROP POLICY IF EXISTS case_tasks_insert_authorised
ON public.case_tasks;

CREATE POLICY case_tasks_insert_authorised
ON public.case_tasks
FOR INSERT
TO authenticated
WITH CHECK (
    created_by_user_id = (SELECT auth.uid())
    AND public.recoveriq_can_access_case(org_id, case_id)
    AND task_status = 'PENDING'
    AND task_type = 'FOLLOW_UP'
    AND assigned_to_agent_profile_id IN (
        SELECT ap.id
        FROM public.agent_profiles ap
        WHERE ap.org_id = case_tasks.org_id
          AND ap.user_id = (SELECT auth.uid())
          AND ap.employment_status = 'ACTIVE'
    )
);

COMMIT;
