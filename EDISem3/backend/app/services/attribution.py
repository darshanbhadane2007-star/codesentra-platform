"""Exact grouped baseline Shapley values on model probability, not causal effects."""
from math import comb


def explain(predict, features):
    groups = {"Added lines": ["la"], "Deleted lines": ["ld"],
              "File spread": ["nfiles","ndirs","nexts"], "Diff hunks": ["hunks"],
              "Test file ratio": ["test_ratio"]}
    n = len(groups)
    rows = []
    for mask in range(1 << n):
        row = dict(features)
        for i, keys in enumerate(groups.values()):
            if not mask & (1 << i):
                for k in keys:
                    row[k] = 0
        rows.append(row)
    result = predict(rows)
    scores = [p["risk_score"] for p in result["predictions"]]
    effects = {}
    for i, group in enumerate(groups):
        bit = 1 << i
        effects[group] = sum((scores[m | bit]-scores[m]) / (n * comb(n-1, m.bit_count()))
                             for m in range(1 << n) if not m & bit)
    return result, {"baseline": scores[0], "contributions": effects}
