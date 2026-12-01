-- learners_select used to call private.can_view_learner(id), which reads the
-- learners table again. INSERT ... RETURNING checks the SELECT policy before
-- that lookup can see the new row, so creating an apprenant failed for every
-- role. The policy now reads the row being checked.
-- Do not edit migrations already applied on the hosted project.

drop policy if exists learners_select on public.learners;
create policy learners_select on public.learners
for select to authenticated
using (
  private.is_super_admin()
  or (
    establishment_id = private.current_establishment_id()
    and (
      private.current_role() = 'center_admin'
      or (
        private.current_role() = 'teacher'
        and exists (
          select 1
          from public.group_members gm
          join public.groups g on g.id = gm.group_id
          where gm.learner_id = learners.id
            and g.teacher_id = (select auth.uid())
        )
      )
    )
  )
);

insert into public.schema_meta (version) values ('20261020242000')
on conflict (version) do nothing;
