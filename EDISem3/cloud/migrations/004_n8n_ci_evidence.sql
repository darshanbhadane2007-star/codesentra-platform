-- Store CI evidence returned by n8n CS-02-04 and expose a sync-authenticated summary for the web app.
create table if not exists codesentra.automation_ci_results (
  delivery_id uuid primary key references codesentra.automation_deliveries(delivery_id) on delete cascade,
  event_type text not null check (event_type in ('push', 'pull_request')),
  target_sha text not null check (target_sha ~ '^[a-f0-9]{40}$'),
  pr_number integer,
  run_id bigint,
  run_url text,
  state text not null,
  conclusion text,
  execution jsonb,
  updated_at timestamptz not null default now()
);

alter table codesentra.automation_ci_results enable row level security;
revoke all on codesentra.automation_ci_results from public, anon, authenticated;

-- Called by the codesentra-events Edge Function after validating x-codesentra-token against Vault.
create or replace function public.codesentra_event_record_evidence(
  token text,
  delivery uuid,
  kind text,
  target text,
  pr integer default null,
  ci_run_id bigint default null,
  ci_run_url text default null,
  ci_state text default 'completed',
  ci_conclusion text default null,
  ci_execution jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected text;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'codesentra_n8n_header_v1';
  if expected is null or token is null or
     extensions.digest(convert_to(token, 'UTF8'), 'sha256') <>
     extensions.digest(convert_to(expected, 'UTF8'), 'sha256') then
    raise insufficient_privilege;
  end if;

  if not exists (select 1 from codesentra.automation_deliveries where delivery_id = delivery) then
    return '{"status":"unknown_delivery"}'::jsonb;
  end if;

  insert into codesentra.automation_ci_results (
    delivery_id, event_type, target_sha, pr_number, run_id, run_url, state, conclusion, execution, updated_at
  ) values (
    delivery, kind, target, pr, ci_run_id, ci_run_url, ci_state, ci_conclusion, ci_execution, now()
  )
  on conflict (delivery_id) do update set
    run_id = excluded.run_id,
    run_url = excluded.run_url,
    state = excluded.state,
    conclusion = excluded.conclusion,
    execution = coalesce(excluded.execution, codesentra.automation_ci_results.execution),
    updated_at = now();

  return jsonb_build_object('status', 'recorded', 'deliveryId', delivery);
end
$$;

-- Read-only automation summary for the CodeSentra web backend using the existing sync key.
create or replace function public.codesentra_automation_summary()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  supplied text := current_setting('request.headers', true)::jsonb->>'x-codesentra-sync';
  cfg_enabled boolean := false;
  counts_json jsonb;
  deliveries_json jsonb;
  ci_json jsonb;
begin
  if supplied is null or not exists (
    select 1 from codesentra.sync_access
    where digest = encode(extensions.digest(convert_to(supplied, 'UTF8'), 'sha256'), 'hex')
  ) then
    raise insufficient_privilege using message = 'Access denied';
  end if;

  select coalesce((select enabled from codesentra.automation_config where singleton), false) into cfg_enabled;

  select coalesce(jsonb_object_agg(state, cnt), '{}'::jsonb)
  into counts_json
  from (
    select state, count(*)::int as cnt
    from codesentra.automation_deliveries
    group by state
  ) s;

  select coalesce(jsonb_agg(d), '[]'::jsonb)
  into deliveries_json
  from (
    select
      delivery_id as "deliveryId",
      event_type as "eventType",
      state,
      attempts,
      payload->>'ref' as ref,
      coalesce(payload->>'after', payload#>>'{pull_request,head,sha}') as "targetSha",
      (payload->>'number')::int as "prNumber",
      created_at as "createdAt"
    from codesentra.automation_deliveries
    order by created_at desc
    limit 10
  ) d;

  select coalesce(jsonb_agg(r), '[]'::jsonb)
  into ci_json
  from (
    select
      delivery_id as "deliveryId",
      event_type as "eventType",
      target_sha as "targetSha",
      pr_number as "prNumber",
      run_id as "runId",
      run_url as "runUrl",
      state,
      conclusion,
      execution,
      updated_at as "updatedAt"
    from codesentra.automation_ci_results
    order by updated_at desc
    limit 10
  ) r;

  return jsonb_build_object(
    'enabled', cfg_enabled,
    'counts', counts_json,
    'recentDeliveries', deliveries_json,
    'recentCiResults', ci_json
  );
end
$$;

revoke all on function public.codesentra_event_record_evidence(text, uuid, text, text, integer, bigint, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.codesentra_event_record_evidence(text, uuid, text, text, integer, bigint, text, text, text, jsonb) to service_role;

revoke all on function public.codesentra_automation_summary() from public;
grant execute on function public.codesentra_automation_summary() to anon, authenticated, service_role;
