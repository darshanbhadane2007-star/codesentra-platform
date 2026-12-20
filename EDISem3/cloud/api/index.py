import os, asyncio
from store import active_store as store
os.environ.update(GITHUB_REDIRECT_URI='https://codesentra-darshan.vercel.app/api/auth/github/callback',GITHUB_SCOPES='read:user user:email',DATABASE_PATH=str(store.path), ARCHIVE_DIR=str(store.root/'uploads'),MAX_ARCHIVE_BYTES='3000000',CORS_ORIGINS='https://codesentra-darshan.vercel.app',FRONTEND_URL='https://codesentra-darshan.vercel.app',LOCAL_REPOSITORY_ROOTS=str(store.root/'disabled'))
assert len(os.environ['JWT_SECRET'])>=32
from app.main import app
from app.db.database import initialize_database
from fastapi.responses import JSONResponse
lock=asyncio.Lock()

@app.middleware('http')
async def state(request, call_next):
    if int(request.headers.get('content-length') or 0)>3200000:
        return JSONResponse({'detail':'3 MB maximum upload'},413)
    path=request.url.path
    if '/local-git' in path:
        return JSONResponse({'detail':'Local disk access requires the desktop server. Use a public GitHub URL or a ZIP.'},422)
    if path == '/api/auth/github/available':
        return JSONResponse({'enabled':bool(os.getenv('GITHUB_CLIENT_ID') and os.getenv('GITHUB_CLIENT_SECRET'))},headers={'Cache-Control':'no-store'})
    if path.startswith('/api/auth/github') and not (os.getenv('GITHUB_CLIENT_ID') and os.getenv('GITHUB_CLIENT_SECRET')):
        return JSONResponse({'detail':'GitHub OAuth has not been configured. Use email and password.'},503)
    async with lock:
        try:
            await asyncio.to_thread(store.load)
            initialize_database()
            result=await call_next(request)
            if result.status_code<400 and ((request.method!='GET' and path!='/api/github/analyze' and not path.startswith('/api/ml/')) or path.endswith('/callback')):
                await asyncio.to_thread(store.save)
            result.headers['Cache-Control']='no-store'
            return result
        except Exception as e:
            print('API issue:',type(e).__name__)
            return JSONResponse({'detail':'Service temporarily unavailable. Refresh before retrying.'},503)
