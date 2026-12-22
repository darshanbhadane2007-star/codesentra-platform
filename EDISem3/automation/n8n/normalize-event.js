const e = $input.first().json;
const p = e.payload ?? {};
const repo = p.repository ?? {};
const sha = /^[a-f0-9]{40}$/;
if (String(repo.id) !== '1465676546' ||
    String(repo.full_name).toLowerCase() !== 'darshanbhadane2007-star/ai_code_change_regression') {
  throw new Error('Repository is outside CodeSentra automation scope');
}
if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(e.deliveryId)) throw new Error('Invalid delivery');
let base, target, prNumber = null;
if (e.eventType === 'push' && ['refs/heads/main','refs/heads/deploy/cloud'].includes(p.ref)) {
  base = p.before; target = p.after;
} else if (e.eventType === 'pull_request' && ['opened','reopened','synchronize'].includes(p.action) && ['main','deploy/cloud'].includes(p.pull_request?.base?.ref)) {
  base = p.pull_request?.base?.sha; target = p.pull_request?.head?.sha; prNumber = p.number;
  if (!Number.isInteger(Number(prNumber)) || Number(prNumber)<=0) throw new Error('Invalid PR number');
} else throw new Error('Unsupported event');
if (!sha.test(base) || !sha.test(target) || /^0+$/.test(target)) throw new Error('Invalid revision');
return [{json:{deliveryId:e.deliveryId,eventType:e.eventType,base,target,prNumber}}];
