const event = $('Validate event').first().json;
const runs = $input.first().json.workflow_runs;
if (!Array.isArray(runs)) throw new Error('Unexpected GitHub response');
const matches = runs.filter(r => r.head_sha === event.target && r.event === event.eventType && (
  event.prNumber === null || r.pull_requests?.some(pr => Number(pr.number) === Number(event.prNumber))
));
matches.sort((a,b) => b.run_number-a.run_number || b.run_attempt-a.run_attempt);
const run = matches[0];
if (!run) return [{json:{...event,state:'awaiting_ci',testOutcome:'unavailable'}}];
if (!Number.isSafeInteger(run.id)||run.id<=0) throw new Error('Invalid CI run ID');
const root='https://github.com/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION/actions/runs/'+run.id;
return [{json:{...event,runId:run.id,state:run.status,conclusion:run.status==='completed'?run.conclusion:null,
  testOutcome:'read_codesentra_execution_artifact',runUrl:root,
  artifactsApi:'https://api.github.com/repos/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION/actions/runs/'+run.id+'/artifacts'}}];
