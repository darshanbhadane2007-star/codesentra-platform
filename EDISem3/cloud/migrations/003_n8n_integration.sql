-- A separate, single-repository integration. Existing user state is untouched.
create table codesentra.automation_config (
 singleton boolean primary key check(singleton),
 enabled boolean not null default false
);
insert into codesentra.automation_config values(true,false);
create table codesentra.automation_deliveries (
 delivery_id uuid primary key,
 body_digest text unique not null,
 event_type text not null check(event_type in ('push','pull_request')),
 payload jsonb not null,
 state text not null default 'queued' check(state in ('queued','running','forwarded','dead_letter')),
 attempts integer not null default 0,
 next_attempt timestamptz not null default now(),
 lease_id uuid,
 lease_until timestamptz,
 created_at timestamptz not null default now()
);
create index automation_delivery_due on codesentra.automation_deliveries(state,next_attempt);
alter table codesentra.automation_config enable row level security;
alter table codesentra.automation_deliveries enable row level security;
revoke all on codesentra.automation_config,codesentra.automation_deliveries from public,anon,authenticated;

-- Validate original bytes in the database, without returning the Vault secret.
create function public.codesentra_event_ingest(delivery uuid, kind text, signature text, body_b64 text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 secret text; raw bytea; p jsonb; safe jsonb; matched boolean;
begin
 if signature is null or signature !~ '^sha256=[a-f0-9]{64}$' or length(body_b64)>4300000 then
   return '{"status":"invalid"}';
 end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='codesentra_github_webhook_v1';
 if secret is null then return '{"status":"unconfigured"}'; end if;
 raw:=decode(body_b64,'base64');
 if extensions.digest(convert_to(signature,'UTF8'),'sha256') <>
   extensions.digest(convert_to('sha256='||encode(extensions.hmac(raw,convert_to(secret,'UTF8'),'sha256'),'hex'),'UTF8'),'sha256')
 then return '{"status":"invalid"}'; end if;
 p:=convert_from(raw,'UTF8')::jsonb;
 if p#>>'{repository,id}' is distinct from '1465676546' or lower(p#>>'{repository,full_name}') is distinct from 'darshanbhadane2007-star/ai_code_change_regression'
 then return '{"status":"repository_denied"}'; end if;
 if kind='ping' then return '{"status":"pong"}'; end if;
 if kind='push' and p->>'ref' in ('refs/heads/main','refs/heads/deploy/cloud') and
   p->>'before' ~ '^[a-f0-9]{40}$' and p->>'after' ~ '^[a-f0-9]{40}$' and p->>'after' <> repeat('0',40)
 then
   safe:=jsonb_build_object('ref',p->'ref','before',p->'before','after',p->'after');
 elsif kind='pull_request' and p->>'action' in ('opened','synchronize','reopened')
   and p#>>'{pull_request,base,ref}' in ('main','deploy/cloud')
   and p#>>'{pull_request,base,sha}' ~ '^[a-f0-9]{40}$'
   and p#>>'{pull_request,head,sha}' ~ '^[a-f0-9]{40}$'
   and p->>'number' ~ '^[1-9][0-9]{0,8}$'
 then
   safe:=jsonb_build_object('action',p->'action','number',p->'number','pull_request',
      jsonb_build_object('number',p->'number','base',jsonb_build_object('sha',p#>'{pull_request,base,sha}','ref',p#>'{pull_request,base,ref}'),
      'head',jsonb_build_object('sha',p#>'{pull_request,head,sha}','ref',p#>'{pull_request,head,ref}')));
 else return '{"status":"ignored"}'; end if;
 -- Do not forward commit messages, diffs, author emails, sender profiles or source code.
 safe:=safe||jsonb_build_object('repository',jsonb_build_object('id',1465676546,'name','AI_CODE_CHANGE_REGRESSION',
   'full_name','darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION','owner',jsonb_build_object('login','darshanbhadane2007-star')));
 insert into codesentra.automation_deliveries(delivery_id,body_digest,event_type,payload)
 values(delivery,encode(extensions.digest(raw,'sha256'),'hex'),kind,safe) on conflict do nothing;
 if found then return '{"status":"queued"}'; else return '{"status":"duplicate"}'; end if;
exception when invalid_text_representation or character_not_in_repertoire or invalid_parameter_value then
 return '{"status":"invalid"}';
end $$;

-- Claim one delivery only. The dispatch key and destination credential are in Vault.
create function public.codesentra_event_claim(dispatch_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare expected text; token text; j codesentra.automation_deliveries%rowtype;
begin
 select decrypted_secret into expected from vault.decrypted_secrets where name='codesentra_n8n_dispatch_v1';
 if expected is null or dispatch_key is null or extensions.digest(convert_to(dispatch_key,'UTF8'),'sha256') <>
    extensions.digest(convert_to(expected,'UTF8'),'sha256') then raise insufficient_privilege; end if;
 if not exists(select from codesentra.automation_config where singleton and enabled) then return '{"status":"disabled"}'; end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='codesentra_n8n_header_v1';
 if token is null then return '{"status":"unconfigured"}'; end if;
 update codesentra.automation_deliveries set state='dead_letter',lease_id=null,lease_until=null
 where state='running' and lease_until<now() and attempts>=3;
 with candidate as (select delivery_id from codesentra.automation_deliveries
 where attempts<3 and ((state='queued' and next_attempt<=now()) or (state='running' and lease_until<now()))
 order by created_at limit 1 for update skip locked)
 update codesentra.automation_deliveries d set state='running',attempts=attempts+1,
 lease_until=now()+interval '2 minutes',lease_id=gen_random_uuid()
 from candidate c where c.delivery_id=d.delivery_id returning d.* into j;
 if not found then return '{"status":"empty"}'; end if;
 return jsonb_build_object('status','claimed','deliveryId',j.delivery_id,'eventType',j.event_type,
  'payload',j.payload,'lease',j.lease_id,'headerToken',token);
end $$;

create function public.codesentra_event_finish(delivery uuid, lease uuid, accepted boolean)
returns boolean language sql security definer set search_path='' as $$
 with d as (update codesentra.automation_deliveries set
 state=case when accepted then 'forwarded' when attempts>=3 then 'dead_letter' else 'queued' end,
 next_attempt=now()+make_interval(secs=>60*attempts),lease_id=null,lease_until=null
 where delivery_id=delivery and lease_id=lease and state='running' and lease_until>now() returning 1)
 select exists(select from d)
$$;

revoke all on function public.codesentra_event_ingest(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.codesentra_event_claim(text) from public,anon,authenticated;
revoke all on function public.codesentra_event_finish(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.codesentra_event_ingest(uuid,text,text,text) to service_role;
grant execute on function public.codesentra_event_claim(text) to service_role;
grant execute on function public.codesentra_event_finish(uuid,uuid,boolean) to service_role;

-- Retry scheduler is dormant until configuration is enabled explicitly.
create extension if not exists pg_net;
select cron.schedule('codesentra-n8n-dispatch','* * * * *',$cron$
 select net.http_post(
   url:='https://lljfbdodedqjpnyqdxic.supabase.co/functions/v1/codesentra-events/dispatch',
   headers:=jsonb_build_object('Content-Type','application/json','x-codesentra-dispatch',s.decrypted_secret),
   body:='{}'::jsonb, timeout_milliseconds:=25000)
 from vault.decrypted_secrets s
 where s.name='codesentra_n8n_dispatch_v1'
 and exists(select from codesentra.automation_config where singleton and enabled)
 and exists(select from codesentra.automation_deliveries where
   (state='queued' and next_attempt<=now()) or (state='running' and lease_until<now()));
$cron$);
