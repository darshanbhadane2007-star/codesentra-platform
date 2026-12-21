create schema codesentra;
revoke all on schema codesentra from public, anon, authenticated;
create table codesentra.projects (
 owner_id text not null, project_id text not null, metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
 created_at timestamptz not null default now(), primary key(owner_id,project_id)
);
create table codesentra.jobs (
 id uuid primary key default gen_random_uuid(), owner_id text not null, project_id text not null,
 revision text not null check(revision ~ '^[0-9a-f]{40}$'),
 request_id uuid not null, unique(owner_id,request_id), kind text not null check(kind in ('analysis','tests','report')),
 state text not null default 'queued' check(state in ('queued','running','passed','failed','cancelled')),
 attempts int not null default 0, lease_id uuid, lease_until timestamptz,
 created_at timestamptz not null default now(), result jsonb,
 foreign key(owner_id,project_id) references codesentra.projects(owner_id,project_id) on delete cascade
);
create index jobs_owner_project on codesentra.jobs(owner_id,project_id);
create index jobs_claim on codesentra.jobs(state,created_at);
create table codesentra.coverage (
 job_id uuid references codesentra.jobs(id) on delete cascade,
 path text not null, lines integer[] not null, branches jsonb not null default '[]', primary key(job_id,path)
);
alter table codesentra.projects enable row level security;
alter table codesentra.jobs enable row level security;
alter table codesentra.coverage enable row level security;
revoke all on all tables in schema codesentra from public, anon, authenticated;
create function codesentra.claim() returns setof codesentra.jobs language sql security invoker set search_path='' as $$
 with candidate as (
 select id from codesentra.jobs where state='queued' or (state='running' and lease_until<now())
 order by created_at limit 1 for update skip locked
 )
 update codesentra.jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '15 minutes',attempts=attempts+1
 from candidate c where j.id=c.id returning j.*
$$;
create function codesentra.finish(job uuid, lease uuid, passed boolean, output jsonb) returns boolean language sql security invoker set search_path='' as $$
 with done as (update codesentra.jobs set state=case when passed then 'passed' else 'failed' end,result=output,lease_until=null,lease_id=null
 where id=job and lease_id=lease and state='running' and lease_until>now() returning id) select exists(select 1 from done)
$$;
revoke execute on all functions in schema codesentra from public, anon, authenticated;
