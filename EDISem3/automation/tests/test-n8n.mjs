import assert from 'node:assert/strict';
import fs from 'node:fs';
const normal=fs.readFileSync(new URL('../n8n/normalize-event.js',import.meta.url),'utf8');
const result=fs.readFileSync(new URL('../n8n/read-advisor-result.js',import.meta.url),'utf8');
const invoke=(code,data,previous={})=>Function('$input','$',code)({first:()=>({json:data})},()=>({first:()=>({json:previous})}))[0].json;
const fixture={deliveryId:'53dd89cd-fc04-491e-9833-65082a627e96',eventType:'push',payload:{repository:{id:1465676546,full_name:'darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION'},ref:'refs/heads/deploy/cloud',before:'a'.repeat(40),after:'b'.repeat(40)}};
const event=invoke(normal,fixture);
assert.equal(event.target,'b'.repeat(40));
assert.throws(()=>invoke(normal,{...fixture,payload:{...fixture.payload,repository:{id:1,full_name:'elsewhere/other'}}}));
assert.throws(()=>invoke(normal,{...fixture,payload:{...fixture.payload,after:'../../bad'}}));
assert.equal(invoke(result,{workflow_runs:[]},event).state,'awaiting_ci');
assert.equal(invoke(result,{workflow_runs:[{id:12,event:'push',head_sha:event.target,run_number:5,run_attempt:1,status:'in_progress',conclusion:'success'}]},event).conclusion,null);
const finished=invoke(result,{workflow_runs:[{id:13,event:'push',head_sha:event.target,run_number:6,run_attempt:1,status:'completed',conclusion:'failure'}]},event);
assert.equal(finished.conclusion,'failure');
assert.equal(finished.testOutcome,'read_codesentra_execution_artifact');

const cs00=JSON.parse(fs.readFileSync(new URL('../n8n/CS-00-error-handler.json',import.meta.url),'utf8'));
assert.ok(cs00.nodes.some(n=>n.type==='n8n-nodes-base.errorTrigger'));

const cs01=JSON.parse(fs.readFileSync(new URL('../n8n/CS-01-verified-events.json',import.meta.url),'utf8'));
const cs01Webhook=cs01.nodes.find(n=>n.type==='n8n-nodes-base.webhook');
assert.equal(cs01Webhook.parameters.path,'codesentra-verified-events');
assert.equal(cs01Webhook.parameters.authentication,'headerAuth');
assert.equal(cs01.nodes.find(n=>n.id==='cs01-validate-event').onError,'continueErrorOutput');
assert.equal(cs01.nodes.find(n=>n.id==='cs01-execute-ci-evidence').parameters.options.waitForSubWorkflow,false);

const cs02=JSON.parse(fs.readFileSync(new URL('../n8n/CS-02-04-ci-evidence.json',import.meta.url),'utf8'));
assert.equal(cs02.nodes.find(n=>n.name==='Read advisor runs').retryOnFail,true);
assert.ok(cs02.nodes.some(n=>n.type==='n8n-nodes-base.wait'));
assert.ok(cs02.nodes.some(n=>n.type==='n8n-nodes-base.compression'));

console.log('All n8n logic and workflow contract fixtures passed');
