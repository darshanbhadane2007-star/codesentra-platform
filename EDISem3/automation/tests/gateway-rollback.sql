begin;
do $test$
declare secret text; dk text; raw bytea; sig text; b64 text; id uuid:=gen_random_uuid(); j jsonb; r jsonb;
begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='codesentra_github_webhook_v1';
 select decrypted_secret into dk from vault.decrypted_secrets where name='codesentra_n8n_dispatch_v1';
 raw:=convert_to(jsonb_build_object('repository',jsonb_build_object('id',1465676546,'full_name','darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION'),
 'ref','refs/heads/deploy/cloud','before',repeat('a',40),'after',repeat('b',40),'fixture',id)::text,'UTF8');
 b64:=encode(raw,'base64'); sig:='sha256='||encode(extensions.hmac(raw,convert_to(secret,'UTF8'),'sha256'),'hex');
 assert (public.codesentra_event_ingest(id,'push','sha256='||repeat('0',64),b64)->>'status')='invalid';
 assert (public.codesentra_event_ingest(id,'ping',sig,b64)->>'status')='pong';
 assert (public.codesentra_event_ingest(id,'push',sig,b64)->>'status')='queued';
 assert (public.codesentra_event_ingest(id,'push',sig,b64)->>'status')='duplicate';
 assert (public.codesentra_event_ingest(gen_random_uuid(),'push',sig,b64)->>'status')='duplicate';
 assert (public.codesentra_event_claim(dk)->>'status')='disabled';
 begin perform public.codesentra_event_claim('wrong'); raise exception 'unauthorized dispatch accepted'; exception when insufficient_privilege then null; end;
 update codesentra.automation_config set enabled=true;
 j:=public.codesentra_event_claim(dk);
 assert j->>'status'='claimed' and j->>'deliveryId'=id::text;
 assert j->'payload'->>'fixture' is null;
 assert not public.codesentra_event_finish(id,gen_random_uuid(),true);
 assert public.codesentra_event_finish(id,(j->>'lease')::uuid,false);
 assert (select state from codesentra.automation_deliveries where delivery_id=id)='queued';
 update codesentra.automation_deliveries set next_attempt=now() where delivery_id=id;
 j:=public.codesentra_event_claim(dk);
 assert j->>'deliveryId'=id::text;
 assert public.codesentra_event_finish(id,(j->>'lease')::uuid,true);
 assert (select state from codesentra.automation_deliveries where delivery_id=id)='forwarded';
 raw:=convert_to('{"repository":{"id":1,"full_name":"other/repo"}}','UTF8');
 assert (public.codesentra_event_ingest(gen_random_uuid(),'push','sha256='||encode(extensions.hmac(raw,convert_to(secret,'UTF8'),'sha256'),'hex'),encode(raw,'base64'))->>'status')='repository_denied';
end $test$;
rollback;
select 'signature, replay, disabled mode, tenancy, lease, retry and ack passed' as result;
