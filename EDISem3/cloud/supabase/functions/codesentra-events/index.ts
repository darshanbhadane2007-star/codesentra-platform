// Service-role key is supplied by Supabase only in the Edge runtime.
const base = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const destination = "https://rdxrusher.app.n8n.cloud/webhook/codesentra-verified-events";
async function rpc(name: string, args: object) {
  const r = await fetch(base + "/rest/v1/rpc/" + name, {
    method: "POST", headers: {apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json"},
    body: JSON.stringify(args), signal: AbortSignal.timeout(10000), redirect: "error"
  });
  if (!r.ok) throw new Error(r.status === 403 ? "denied" : "database");
  return await r.json();
}
const response = (status: number, result: object) => new Response(JSON.stringify(result), {
  status, headers: {"Content-Type": "application/json", "Cache-Control": "no-store"}
});
function encode(data: Uint8Array) {
  let s = "";
  for (let i=0; i<data.length; i+=16384) s+=String.fromCharCode(...data.subarray(i,i+16384));
  return btoa(s);
}
Deno.serve(async (req) => {
  if(req.method !== "POST") return response(405,{status:"method_not_allowed"});
  try {
    const pathname = new URL(req.url).pathname;
    if (pathname.endsWith("/evidence")) {
      const token = req.headers.get("x-codesentra-token") || "";
      if (!token || token.length > 256) return response(403, {status:"denied"});
      const body = await req.json();
      if (!body || typeof body !== "object" || !/^[a-f0-9-]{36}$/i.test(String(body.deliveryId || "")) ||
          !/^[a-f0-9]{40}$/.test(String(body.target || ""))) {
        return response(400, {status:"invalid"});
      }
      const r = await rpc("codesentra_event_record_evidence", {
        token,
        delivery: body.deliveryId,
        kind: body.eventType,
        target: body.target,
        pr: body.prNumber ?? null,
        ci_run_id: body.runId ?? null,
        ci_run_url: body.runUrl ?? null,
        ci_state: body.state ?? "completed",
        ci_conclusion: body.conclusion ?? null,
        ci_execution: body.execution ?? null,
      });
      return response(r.status === "recorded" ? 200 : 404, r);
    }
    if (pathname.endsWith("/dispatch")) {
      const key=req.headers.get("x-codesentra-dispatch");
      if (!key || key.length>256) return response(403,{status:"denied"});
      const j=await rpc("codesentra_event_claim",{dispatch_key:key});
      if(j.status!=="claimed") return response(200,{status:j.status});
      let accepted=false;
      try {
        const r=await fetch(destination,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
          headers:{"Content-Type":"application/json","x-codesentra-token":j.headerToken},
          body:JSON.stringify({deliveryId:j.deliveryId,eventType:j.eventType,payload:j.payload})});
        accepted=r.ok;
        await r.body?.cancel();
      } catch { /* retry from the durable queue */ }
      const done=await rpc("codesentra_event_finish",{delivery:j.deliveryId,lease:j.lease,accepted});
      return response(done && accepted ? 200 : 503,{status:done && accepted?"forwarded":"retry_or_dead_letter"});
    }
    const id=req.headers.get("x-github-delivery")||"";
    const kind=req.headers.get("x-github-event")||"";
    const signature=req.headers.get("x-hub-signature-256")||"";
    if(!/^[a-f0-9-]{36}$/i.test(id)||!/^sha256=[a-f0-9]{64}$/.test(signature)||kind.length>50)
      return response(403,{status:"invalid"});
    // Enforce the size ceiling even for chunked requests.
    const chunks: Uint8Array[]=[]; let length=0;
    const reader=req.body?.getReader();
    if(!reader)return response(400,{status:"invalid"});
    while(true){
      const {done,value}=await reader.read();if(done)break;
      length+=value.length;if(length>3000000){await reader.cancel();return response(413,{status:"too_large"});}
      chunks.push(value);
    }
    const bytes=new Uint8Array(length);let off=0;
    for(const c of chunks){bytes.set(c,off);off+=c.length;}
    const r=await rpc("codesentra_event_ingest",{delivery:id,kind,signature,body_b64:encode(bytes)});
    const status = r.status==="queued"?202:r.status==="invalid"||r.status==="repository_denied"?403:r.status==="unconfigured"?503:200;
    return response(status,{status:r.status});
  } catch(e) {
    return response(e instanceof Error && e.message==="denied"?403:503,{status:"request_failed"});
  }
});
