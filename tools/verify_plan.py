"""Prioritize selected tests inside the ephemeral CI container, then measure misses."""
import json
import os
from pathlib import Path
import sys
from time import monotonic

PREFIX = 'EDISem3/backend/'


def diagnosis(message):
    # Never emit exception text, source code or local variables.
    for marker, cause, action in [
        ('ModuleNotFoundError', 'Missing module', 'Check the dependency lock and import path.'),
        ('ImportError', 'Import failed', 'Check renamed symbols and circular imports.'),
        ('TimeoutError', 'Timeout', 'Inspect waits and replace external dependencies with fixtures.'),
        ('KeyError', 'Missing key', 'Compare response fields with the expected schema.'),
        ('TypeError', 'Type or call mismatch', 'Check changed function signatures and input types.'),
        ('AssertionError', 'Expectation mismatch', 'Compare actual output with the documented contract.'),
        ('assert ', 'Expectation mismatch', 'Compare actual output with the documented contract.')]:
        if marker in message:
            return [cause, action]
    return ['Unclassified failure', 'Reproduce the case in isolation and inspect its traceback.']


class Recorder:
    def __init__(self, plan, prior):
        self.weights = {}
        self.links = {}
        self.cases = {}
        self.errors = []
        self.plan = plan
        for entry in plan['priority']:
            self.weights[entry['path']] = entry['rank_score']
        # Only reuse a map produced for the exact comparison base.
        if prior.get('sha') == plan['merge_base']:
            for path in plan['changed']:
                for test in prior['links'].get(path, []):
                    self.links.setdefault(test, []).append(path)
                    self.weights[test] = 2

    def pytest_collection_modifyitems(self, items):
        def rank(item):
            return -self.weights.get(PREFIX + item.nodeid.split('::')[0], 0)
        items.sort(key=rank)
        for item in items:
            path = PREFIX + item.nodeid.split('::')[0]
            self.cases[item.nodeid] = dict(priority=path in self.weights, status='not run',
                                           coverage_links=self.links.get(path, []))

    def pytest_collectreport(self, report):
        if report.failed:
            self.errors.append(diagnosis(str(report.longrepr)))

    def pytest_runtest_logreport(self, report):
        case = self.cases[report.nodeid]
        if report.failed:
            case.update(status='failed', phase=report.when, hint=diagnosis(str(report.longrepr)))
        elif case['status'] != 'failed' and (report.skipped or report.when == 'call'):
            case['status'] = report.outcome

    def result(self):
        cases = list(self.cases.values())
        failures = [c for c in cases if c['status'] == 'failed']
        hits = sum(c['priority'] for c in failures)
        return dict(cases=self.cases, collection_errors=self.errors, total=len(cases),
                    prioritized=sum(c['priority'] for c in cases),
                    passed=sum(c['status']=='passed' for c in cases),
                    skipped=sum(c['status']=='skipped' for c in cases),
                    failed=len(failures), missed=len(failures)-hits,
                    recall=hits/len(failures) if failures and not self.errors else None)


def coverage_map(sha):
    from coverage import CoverageData
    data = CoverageData()
    data.read()
    mapping = {}
    for filename in data.measured_files():
        path = Path(filename).resolve().relative_to(Path.cwd())
        related = {PREFIX + context.split('::')[0].split('|')[0]
                   for contexts in data.contexts_by_lineno(filename).values()
                   for context in contexts if context.startswith('tests/')}
        if related:
            mapping[PREFIX + path.as_posix()] = sorted(related)
    return dict(sha=sha, links=mapping)


def main():
    import pytest
    plan = json.loads(Path('plan.json').read_text())
    prior = json.loads(Path('prior.json').read_text())
    output = Path(os.environ.get('REPORT_DIR', '/reports'))
    runner = Recorder(plan, prior)
    start = monotonic()
    status = pytest.main(['-q','tests','--cov=app','--cov-context=test','--cov-report=',
                          '--junitxml='+str(output/'junit.xml')], plugins=[runner])
    report = runner.result()
    report.update(head=plan['head'], exit_code=int(status), seconds=round(monotonic()-start, 3),
                  base_coverage_used=prior.get('sha') == plan['merge_base'])
    (output/'execution.json').write_text(json.dumps(report, indent=2))
    if status == 0 and report['passed']:
        (output/'links.json').write_text(json.dumps(coverage_map(plan['head'])))
    return int(status) or (0 if report['passed'] else 1)


if __name__ == '__main__':
    sys.exit(main())
