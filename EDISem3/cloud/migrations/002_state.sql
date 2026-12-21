create extension if not exists pg_cron;
create table codesentra.sync_access (singleton boolean primary key check(singleton), digest text not null);
create table codesentra.app_state (singleton boolean primary key check(singleton), version bigint not null, payload text not null, updated_at timestamptz not null default now());
alter table codesentra.sync_access enable row level security;
alter table codesentra.app_state enable row level security;
revoke all on codesentra.sync_access,codesentra.app_state from public,anon,authenticated;
create function public.codesentra_sync(expected bigint default null, payload_in text default null, items jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  supplied text := current_setting('request.headers',true)::jsonb->>'x-codesentra-sync';
  rev bigint;
  item jsonb;
  v text;
begin
  if supplied is null or not exists(select from codesentra.sync_access where digest=encode(sha256(convert_to(supplied,'UTF8')),'hex')) then
    raise insufficient_privilege using message='Access denied';
  end if;
  if expected is null then
    return coalesce((select jsonb_build_object('version',version,'data',payload) from codesentra.app_state), '{"version":0}'::jsonb);
  end if;
  if payload_in is null or length(payload_in) not between 80 and 24000000 or jsonb_typeof(items) is distinct from 'array' then raise exception 'Invalid input'; end if;
  perform pg_advisory_xact_lock(47029362);
  select version into rev from codesentra.app_state;
  if coalesce(rev,0) <> expected then return '{"conflict":true}'::jsonb; end if;
  insert into codesentra.app_state values(true,expected+1,payload_in,now())
    on conflict(singleton) do update set version=excluded.version,payload=excluded.payload,updated_at=now();
  delete from codesentra.projects p where not exists(
    select from jsonb_array_elements(items) as i where p.owner_id=i->>'owner' and p.project_id=i->>'id');
  for item in select * from jsonb_array_elements(items) loop
    insert into codesentra.projects(owner_id,project_id,metadata) values(item->>'owner',item->>'id',item->'summary')
    on conflict(owner_id,project_id) do update set metadata=excluded.metadata
    where codesentra.projects.metadata is distinct from excluded.metadata;
    if found then
      v=item->'summary'->>'revision';
      if v ~ '^[0-9a-f]{40}$' then
        insert into codesentra.jobs(owner_id,project_id,revision,request_id,kind)
        values(item->>'owner',item->>'id',v,gen_random_uuid(),'report');
      end if;
    end if;
  end loop;
  return jsonb_build_object('version',expected+1);
end $$;
revoke all on function public.codesentra_sync(bigint,text,jsonb) from public,authenticated;
grant execute on function public.codesentra_sync(bigint,text,jsonb) to anon;
create function codesentra.build_reports() returns integer language plpgsql security invoker set search_path='' as $$
declare j record; meta jsonb; n integer:=0;
begin
 for j in select * from codesentra.jobs where state='queued' and kind='report' order by created_at limit 25 for update skip locked loop
   select metadata into meta from codesentra.projects where owner_id=j.owner_id and project_id=j.project_id;
   if meta->>'revision' is distinct from j.revision then
     update codesentra.jobs set state='cancelled' where id=j.id;
   else
     update codesentra.jobs set state='passed',attempts=attempts+1,
       result=jsonb_build_object('revision',j.revision,'changedFiles',meta->'changedFiles','discovered',meta->'discovered',
       'ranked',meta->'ranked','unranked',greatest(0,(meta->>'discovered')::int-(meta->>'ranked')::int),'generated',now())
       where id=j.id;
     n=n+1;
   end if;
 end loop;
 return n;
end $$;
revoke all on function codesentra.build_reports() from public,anon,authenticated;
select cron.schedule('codesentra-build-reports','* * * * *','select codesentra.build_reports()');
