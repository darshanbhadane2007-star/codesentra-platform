"""Browser regression checks with isolated, mocked API data.
Run a local production preview first, then:
  python -m pip install playwright
  playwright install chromium
  python scripts/test-repository-ui.py
Optionally set TEST_BASE_URL and CHROMIUM_PATH.
"""
import json
import os
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

BASE = os.environ.get('TEST_BASE_URL', 'http://127.0.0.1:4173')
SESSION = {'name':'QA Developer','email':'qa@example.invalid','organization':'QA',
           'method':'password','accessToken':'synthetic-local-test-session'}
PROJECT = {
    'id':'fixture-project','userId':'fixture-user','name':'sample-code','sourceType':'github_url',
    'repoUrl':'https://github.com/example/sample-code','baseRef':'main','targetRef':'feature/review',
    'language':'Python','status':'analyzed','filesCount':2,'createdAt':'2026-01-01T00:00:00Z','updatedAt':'2026-01-02T00:00:00Z',
    'metadata':{'analysis':{
        'repository':'example/sample-code','resolvedTarget':'a'*40,'resolvedBase':'b'*40,
        'changedFiles':[{'path':'backend/app.py','status':'M','additions':14,'deletions':3}],
        'changedFilesCount':1,'linesAdded':14,'linesDeleted':3,'totalTestsDiscovered':4,
        'candidateTests':[{'path':'tests/test_app.py','language':'Python','confidence':88,'mlScore':0.88,'reasons':['Changed module']}],
        'defectRisk':{'riskScore':0.32,'riskLevel':'low','modelUsed':'Fixture'},'mlSummary':{'model_used':'Fixture'}
    }}
}
ROOT = [{'name':n,'path':n,'type':t,'size':s} for n,t,s in [
    ('.github','dir',0),('backend','dir',0),('docs','dir',0),('frontend','dir',0),('ml','dir',0),('tests','dir',0),
    ('.gitignore','file',42),('README.md','file',1024),('requirements.txt','file',84)
]]
SUMMARY = {'name':'sample-code','fullName':'example/sample-code','description':'Code change impact analysis and regression test selection.',
           'private':False,'defaultBranch':'main','language':'Python','stars':0,'forks':0,'openIssues':0,
           'updatedAt':'2026-01-01T00:00:00Z','topics':['regression-testing','typescript','python']}
README = '# CodeSentra AI\nReview a change through its dependencies and select the tests that need to run.\n\n## Getting started\n- Import a repository\n- Compare changes\n- Review the test plan'
fail_browser = False


def route_api(route):
    global fail_browser
    url = urlsplit(route.request.url)
    query = parse_qs(url.query)
    if url.path == '/api/auth/login':
        route.fulfill(json={'user':SESSION,'accessToken':SESSION['accessToken']})
    elif url.path == '/api/projects':
        route.fulfill(json=[PROJECT])
    elif url.path.endswith('/diff'):
        route.fulfill(json=[{'path':'backend/app.py','patch':'@@ -1 +1 @@\n-before\n+after'}])
    elif url.path.endswith('/summary'):
        route.fulfill(json=SUMMARY)
    elif url.path.endswith('/browse'):
        if fail_browser:
            route.fulfill(status=404,json={'detail':'Fixture repository unavailable'})
            return
        path = query.get('path',[''])[0]
        if path == 'README.md':
            result = {'kind':'file','path':path,'name':path,'size':1024,'text':README,'message':''}
        elif path == 'backend':
            result = {'kind':'directory','path':path,'entries':[{'name':'app.py','path':'backend/app.py','type':'file','size':29}]}
        elif path == 'backend/app.py':
            result = {'kind':'file','path':path,'name':'app.py','size':29,'text':'print("fixture only")\n','message':''}
        else:
            result = {'kind':'directory','path':path,'entries':ROOT}
        route.fulfill(json=result)
    else:
        route.fulfill(json={'enabled':False,'connected':False,'authorizationAvailable':False})


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    context = browser.new_context(viewport={'width':1280,'height':880})
    context.add_init_script(f'localStorage.setItem("s7.pulse.session", {json.dumps(json.dumps(SESSION))})')
    context.route('**/api/**',route_api)
    page = context.new_page()
    errors = []
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(BASE+'/workspace',wait_until='networkidle')
    page.get_by_role('heading',name='sample-code',level=1,exact=True).wait_for()
    page.get_by_role('button',name='backend Directory').wait_for()
    page.get_by_role('heading',name='CodeSentra AI',exact=True).wait_for()
    assert page.locator('.cs-brand').is_visible()
    assert page.locator('.cs-brand img').evaluate('(img)=>img.complete && img.naturalWidth > 0')
    assert page.evaluate('document.fonts.check(\'14px "Mona Sans"\')')
    if os.environ.get('SCREENSHOT_DIR'):
        page.screenshot(path=os.environ['SCREENSHOT_DIR']+'/codesentra-desktop.png',full_page=True)
    page.get_by_role('button',name='backend Directory').click()
    page.get_by_role('button',name='app.py',exact=False).click()
    page.get_by_text('print("fixture only")',exact=False).wait_for()
    page.get_by_role('button',name='Root',exact=True).click()
    page.get_by_role('button',name='backend Directory').wait_for()
    page.keyboard.press('/')
    assert page.get_by_role('textbox',name='Filter files and tests').evaluate('(input)=>document.activeElement===input')
    page.get_by_role('textbox',name='Filter files and tests').fill('requirements')
    assert page.get_by_role('button',name='requirements.txt',exact=False).is_visible()
    assert not page.get_by_role('button',name='backend Directory').is_visible()
    page.get_by_role('button',name='Clear search').click()
    page.get_by_role('button',name='Test plan',exact=True).click()
    page.get_by_text('1 selected · 4 found',exact=False).wait_for()
    page.locator('input[type=range]').fill('1')
    page.get_by_text('No scores met the threshold.',exact=False).wait_for()
    page.get_by_text('1 selected · 4 found',exact=False).wait_for()
    page.locator('label.entry input[type=checkbox]').first.uncheck()
    page.get_by_text('0 selected · 4 found',exact=False).wait_for()
    page.get_by_text('Clear overrides',exact=True).click()
    page.get_by_text('1 selected · 4 found',exact=False).wait_for()
    page.get_by_text('Prepare run',exact=True).click()
    with page.expect_download() as d:
        page.get_by_text('Download plan',exact=False).click()
    plan=json.loads(d.value.path().read_text())
    plan.update(runId='e4c74331-c29b-405f-9096-c52703127ad0',status='passed',exitCode=0,seconds=2)
    page.get_by_label('Import run result').set_input_files(dict(name='test.json',mimeType='application/json',buffer=json.dumps(plan).encode()))
    page.get_by_text('Imported run',exact=False).first.wait_for()
    page.get_by_role('button',name='File changes',exact=True).click()
    page.get_by_text('Load inline diff').click()
    page.locator('summary').first.click()
    page.get_by_text('+after',exact=True).wait_for()
    page.get_by_role('button',name='Report',exact=True).click()
    for name in ['CSV','HTML','JSON']:
        with page.expect_download() as d:
            page.get_by_role('button',name=name,exact=True).click()
        assert 'e4c74331' in d.value.path().read_text()
    print('Plan, result import, inline patch and report checks passed')
    page.get_by_role('button',name='Code',exact=True).click()
    page.get_by_role('button',name='backend Directory').wait_for()
    fail_browser=True
    page.get_by_role('button',name='Refresh',exact=True).click()
    page.get_by_text('Showing saved changed files.',exact=True).wait_for()
    fail_browser=False
    page.get_by_role('button',name='Retry',exact=True).click()
    page.get_by_role('button',name='backend Directory').wait_for()
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    if os.environ.get('SCREENSHOT_DIR'):
        page.screenshot(path=os.environ['SCREENSHOT_DIR']+'/codesentra-mobile.png',full_page=True)
    assert not errors, errors
    for width in (1280,390):
        page.set_viewport_size({'width':width,'height':880})
        assert page.locator('.cs-comparison-beam[data-active]').is_visible()
        page.locator('.cs-import').click()
        page.locator('.cs-source').first.wait_for()
        assert page.locator('.cs-source-grid [data-active]').count()==1
        page.locator('.cs-source').nth(1).click()
        assert page.locator('[data-active] .cs-source[aria-pressed=true]').inner_text().startswith('Connect GitHub')
        page.locator('.cs-source').first.click()
        page.wait_for_timeout(650)
        if os.environ.get('SCREENSHOT_DIR'):
            page.screenshot(path=os.environ['SCREENSHOT_DIR']+'/import-'+str(width)+'.png',full_page=True)
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),width
        page.get_by_role('button',name='Code',exact=True).first.click()
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.cs-import').evaluate('el=>getComputedStyle(el).animationName')=='none'
    assert not errors,errors
    # The sign-in layout is still the original auth form, with updated branding.
    signed_out = browser.new_context(viewport={'width':1280,'height':880})
    signed_out.route('**/api/**',route_api)
    login = signed_out.new_page()
    login.goto(BASE+'/login',wait_until='domcontentloaded')
    login.get_by_role('heading',name='Sign in to CodeSentra AI',exact=True).wait_for()
    assert login.get_by_alt_text('CodeSentra AI',exact=True).evaluate('(img)=>img.complete && img.naturalWidth > 0')
    if os.environ.get('SCREENSHOT_DIR'):
        login.screenshot(path=os.environ['SCREENSHOT_DIR']+'/codesentra-login.png',full_page=True)
    login.locator('input[type=email]').fill(SESSION['email'])
    login.locator('input[type=password]').fill('mock-session-password')
    login.get_by_role('button',name='Sign in to Workspace').click()
    login.wait_for_url('**/workspace')
    for refresh in (False,True):
        if refresh:
            login.reload()
        login.get_by_role('heading',name='sample-code',level=1,exact=True).wait_for()
        assert login.locator('.cs-tabs button[aria-current=page]').inner_text() == 'Code'
        assert login.locator('.cs-tabs a[href$="/pulls"]').count() == 1
        assert login.locator('.cs-metrics').count() == 0
    callback = browser.new_context()
    callback.add_init_script("sessionStorage.setItem('codesentra.github.remember','false')")
    callback.route('**/api/**',route_api)
    callback.route('**/api/auth/me',lambda route: route.fulfill(json=SESSION))
    github = callback.new_page()
    github.goto(BASE+'/workspace?github_connected=1#github_auth=fixture-only')
    github.get_by_role('heading',name='sample-code',level=1,exact=True).wait_for()
    assert github.url == BASE+'/workspace'
    assert github.locator('.cs-tabs button[aria-current=page]').inner_text() == 'Code'
    print('Email sign-in, refresh and GitHub callback opened Code with fixture sessions')
    browser.close()
print('Repository navigation, file preview, search, test-plan navigation, error fallback, branding, and mobile width passed.')
