"""Export trusted training artifacts into data-only JSON trees for inference."""
import base64
import gzip
import io
import json
from pathlib import Path

import joblib
import numpy as np

for fn in Path('ml/models').glob('rf_*_model.json'):
    d=json.loads(fn.read_text())
    pipe=joblib.load(io.BytesIO(base64.b64decode(d['model_b64'])))
    rf=pipe.named_steps['rf']
    def node(t,n):
        if t.children_left[n]==-1:
            v=t.value[n][0]
            return float(v[1]/sum(v))
        return [int(t.feature[n]),float(t.threshold[n]),node(t,t.children_left[n]),node(t,t.children_right[n])]
    trees=[node(est.tree_,0) for est in rf.estimators_]
    med=pipe.named_steps['imputer'].statistics_.tolist()
    meta={**d['metadata'],'feature_names':d['feature_names'],'backend':'exported sklearn'}
    with gzip.open(str(fn)+'.gz','wt') as f:json.dump([trees,med,meta],f,separators=(',',':'))
    from ml.codesentra_ml.model_io import load_model
    model,_=load_model(fn)
    sample=np.random.default_rng(42).normal(2,6,(100,len(med)))
    assert np.allclose(model.predict_proba(sample.tolist()),pipe.predict_proba(sample)[:,1],atol=1e-8)
    print(fn,'100 matching predictions')
