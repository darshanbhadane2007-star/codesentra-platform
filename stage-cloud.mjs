// Run only in an isolated release checkout. Never stage private training data.
import {cpSync,copyFileSync,readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
for(const name of ['app','ml','store.py','cloud_runtime.py']){
  if(existsSync(name)) throw Error('Expected clean checkout: '+name)
}
for(const [src,dst] of [['backend/app','app'],['cloud/app','app'],['ml/codesentra_ml','ml/codesentra_ml'],['cloud/ml/codesentra_ml','ml/codesentra_ml']]){
  cpSync('EDISem3/'+src,dst,{recursive:true,filter:p=>!p.includes('__pycache__')&&(p.endsWith('.py')||!p.split('/').pop().includes('.'))})
}
copyFileSync('EDISem3/cloud/store.py','store.py')
for(const path of ['api/index.py','app/main.py','app/api/routes/automation.py','ml/codesentra_ml/model_io.py'])readFileSync(path)
copyFileSync('EDISem3/cloud/api/index.py','cloud_runtime.py')
for(const model of ['defect_risk','rf_coverage','rf_regression']){
  const path='ml/models/'+model+'_model.json.gz'
  const data=readFileSync('EDISem3/cloud/'+path)
  if(data[0]!==31||data[1]!==139)throw Error('Missing Git LFS model: '+path)
  JSON.parse(gunzipSync(data))
  cpSync('EDISem3/cloud/'+path,path)
}
console.log('Cloud API and three models staged')
