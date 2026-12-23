"""Regression fixture for the staged cloud app. No GitHub or model downloads."""
from unittest.mock import patch

from app.services import github_oauth as gh


def test_large_review():
    files = [dict(filename=f"m{i}.py",status="modified",additions=2,deletions=1,
                  patch="@@ -1 +1 @@\n-a\n+b\n@@ -9 +9 @@\n+c") for i in range(61)]
    tree = [dict(type="blob",path=f"tests/test_m{i}.py") for i in range(263)]
    def read(path, token):
        if "/commits/" in path:
            return dict(sha="a"*40,parents=[dict(sha="b"*40)],files=files)
        return dict(tree=tree)
    with patch.object(gh, "_get_user_token",return_value=None), patch.object(gh,"_read_repo",read), \
         patch.object(gh,"ml_predict",wraps=gh.ml_predict) as predict:
        result=gh.analyze_github_repo("u","sample","demo","main","main")
        assert len(result["candidateTests"])==263
        assert result["hunks"]==122
        risk=result["defectRisk"]
        attr=risk["attribution"]
        assert abs(attr["baseline"]+sum(attr["contributions"].values())-risk["riskScore"])<1e-8
        assert len(predict.call_args_list)==3
        assert all(len(call.args[0][0]["changed_module_paths"])==61 for call in predict.call_args_list)


if __name__ == "__main__":
    test_large_review()
    print("263 ranked tests / 61 paths / 122 hunks passed")
