// Offline checks for every build. No signing keys or provider credentials are needed.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read = file => readFileSync(new URL(file,import.meta.url),'utf8')
const view = read('../src/components/auth/AuthPage.tsx')
const client = read('../src/services/githubService.ts')
const google = read('../../backend/app/api/routes/google_login.py')
const github = read('../../backend/app/api/routes/github.py')
const cloud = read('../../cloud/api/index.py')
const id = google.match(/^CLIENT_ID\s*=\s*["']([^"']+)["']/m)?.[1]
assert.ok(id?.endsWith('.apps.googleusercontent.com'), 'Google audience missing')
assert.ok(view.includes(id), 'Google browser client and backend audience differ')
assert.match(view,/https:\/\/accounts\.google\.com\/gsi\/client/)
assert.match(view,/['"]\/auth\/google['"]/)
assert.match(google,/@router\.post\("\/google"/)
assert.match(cloud,/GITHUB_REDIRECT_URI=['"]https:\/\/codesentra-darshan\.vercel\.app\/api\/auth\/github\/callback['"]/)
for(const path of ['signup','login']){
  assert.ok(client.includes('/auth/github/'+path))
  assert.ok(github.includes('@auth_github_router.get("/'+path+'")'))
}
for(const code of [view,client]){
  assert.doesNotMatch(code,/GOCSPX-|GITHUB_CLIENT_SECRET|GOOGLE_CLIENT_SECRET/,'Do not bundle provider secrets')
}
console.log('Provider client IDs, route names and callback configuration checked.')
