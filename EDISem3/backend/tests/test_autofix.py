from fastapi import HTTPException
import pytest

from app.services.autofix import _diagnose_file, _validate_path


def test_python_syntax_error_detected():
    diags, _ = _diagnose_file("test_app.py", "def broken(:\n    pass\n")
    assert any(d["severity"] == "error" and "SyntaxError" in d["message"] for d in diags)


def test_python_tabs_and_trailing_newline_fixed():
    diags, fixed = _diagnose_file("test_app.py", "def ok():\n\treturn 1")
    assert "    return 1\n" in fixed
    assert any("tab" in d["message"].lower() for d in diags)
    assert any("trailing newline" in d["message"].lower() for d in diags)


def test_json_error_detected():
    diags, _ = _diagnose_file("config.json", "{bad json}")
    assert any(d["severity"] == "error" and "JSON error" in d["message"] for d in diags)


def test_yaml_tab_and_node20_warning():
    diags, fixed = _diagnose_file(".github/workflows/ci.yml", "steps:\n\t- uses: actions/checkout@v4\n")
    assert "\t" not in fixed
    assert any(d["severity"] == "error" for d in diags)
    assert any("deprecation" in d["message"].lower() for d in diags)


def test_js_unclosed_brace_detected():
    diags, _ = _diagnose_file("tests/ledger.test.js", "test('x', () => {\n  const a = 1;\n")
    assert any(d["severity"] == "error" and "Unclosed" in d["message"] for d in diags)


@pytest.mark.parametrize("bad_path", ["../secret.py", "/etc/passwd", ".git/config", "a\\b.py", ""])
def test_validate_path_rejects_traversal(bad_path):
    with pytest.raises(HTTPException) as exc:
        _validate_path(bad_path)
    assert exc.value.status_code == 422
