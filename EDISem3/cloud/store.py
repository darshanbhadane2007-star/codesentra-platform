"""Encrypted Supabase snapshots with optimistic concurrency. Blob retains archives and the pre-migration backup."""
import os
import re
import tempfile
from pathlib import Path

import requests


class ConcurrentUpdate(RuntimeError):
    """Another request committed first. Reload before making changes."""

class Snapshot:
    def __init__(self):
        self.root = Path(tempfile.mkdtemp())
        self.path = self.root/'state.sqlite'
        self.test = os.getenv('LOCAL_TEST')=='1' and not os.getenv('VERCEL')
        self.key = 'v1/state.sqlite'
        if not self.test:
            token=os.environ['BLOB_READ_WRITE_TOKEN']
            store=token.split('_')[3].lower()
            assert re.fullmatch('[a-z0-9]+',store)
            self.base='https://'+store+'.private.blob.vercel-storage.com/'
            self.auth={'Authorization':'Bearer '+token}

    def sync(self,body):
        r=requests.post('https://lljfbdodedqjpnyqdxic.supabase.co/rest/v1/rpc/codesentra_sync',
            headers={'apikey':os.environ['CODESENTRA_PUBLISHABLE'],'x-codesentra-sync':os.environ['CODESENTRA_SYNC_KEY']},
            json=body,timeout=15,allow_redirects=False)
        r.raise_for_status()
        row=r.json()
        if row.get('conflict'):raise ConcurrentUpdate()
        return row

    def cipher(self):
        from cryptography.fernet import Fernet
        return Fernet(os.environ['CODESENTRA_DATA_KEY'].encode())

    def projects(self):
        import json
        import sqlite3
        from contextlib import closing
        rows=[]
        with closing(sqlite3.connect(self.path)) as db:
            if db.execute('pragma quick_check').fetchone()[0]!='ok':
                raise RuntimeError('Invalid snapshot')
            for user,pid,raw in db.execute('select user_id,id,metadata_json from projects'):
                obj=json.loads(raw)
                a=obj.get('analysis') if isinstance(obj,dict) else None
                a=a if isinstance(a,dict) else {}
                def count(value):
                    return value if type(value) is int and 0<=value<2**31 else 0
                target=a.get('resolvedTarget')
                rows.append(dict(owner=user,id=pid,summary=dict(
                    revision=target if isinstance(target,str) and re.fullmatch('[0-9a-f]{40}',target) else None,
                    discovered=count(a.get('totalTestsDiscovered')),changedFiles=count(a.get('changedFilesCount')),
                    ranked=len(a['candidateTests']) if isinstance(a.get('candidateTests'),list) else 0)))
        return rows

    def persist(self,data):
        import zlib
        encrypted=self.cipher().encrypt(zlib.compress(data)).decode()
        result=self.sync(dict(expected=self.version,payload_in=encrypted,items=self.projects()))
        if result['version']!=self.version+1:raise RuntimeError('Storage version mismatch')
        self.version=result['version']
        self.before=data

    def load(self):
        import zlib
        if self.test:return
        self.use_postgres=os.getenv('VERCEL_ENV')=='production'
        if not self.use_postgres:
            return self.load_blob()
        row=self.sync({})
        self.version=row['version']
        if self.version==0:
            self.load_blob()
            if not self.before:raise RuntimeError('Missing migration source')
            self.persist(self.before)
            row=self.sync({})
            if row['version']!=self.version:raise ConcurrentUpdate()
            if zlib.decompress(self.cipher().decrypt(row['data'].encode()))!=self.before:
                raise RuntimeError('Migration mismatch')
        data=zlib.decompress(self.cipher().decrypt(row['data'].encode()))
        if not data.startswith(b'SQLite format 3'):raise RuntimeError('Invalid snapshot')
        self.before=data
        self.path.write_bytes(data)

    def load_blob(self):
        if self.test:return
        r=requests.get(self.base+self.key+'?cache=0',headers=self.auth,timeout=12,allow_redirects=False)
        if r.status_code==404:
            self.etag=None
            self.before=b''
            self.path.unlink(missing_ok=True)
        elif r.status_code==200 and r.content.startswith(b'SQLite format 3'):
            self.etag=r.headers['etag']
            self.before=r.content
            self.path.write_bytes(r.content)
        else:raise RuntimeError('Private storage read failed')

    def upload(self,key,data,etag=None):
        if self.test:return
        headers={**self.auth,'x-api-version':'13','x-vercel-blob-access':'private',
                 'x-add-random-suffix':'0','x-allow-overwrite':'0','x-content-type':'application/octet-stream'}
        if etag:headers.update({'x-if-match':etag,'x-allow-overwrite':'1'})
        r=requests.put('https://vercel.com/api/blob/',params={'pathname':key},headers=headers,data=data,timeout=20,allow_redirects=False)
        if r.status_code==412 and etag and key==self.key:
            # Use the storage service's canonical version tag only after
            # confirming this is still the exact snapshot we operated on.
            meta=requests.get('https://vercel.com/api/blob',params={'url':key},headers={**self.auth,'x-api-version':'13'},timeout=10)
            meta.raise_for_status()
            canonical=meta.json()['etag']
            current=requests.get(self.base+key+'?cache=0',headers=self.auth,timeout=12)
            if current.status_code!=200 or current.content!=self.before:
                raise ConcurrentUpdate('Concurrent update')
            headers['x-if-match']=canonical
            r=requests.put('https://vercel.com/api/blob/',params={'pathname':key},headers=headers,data=data,timeout=20,allow_redirects=False)
        if r.status_code in (409,412) and key == self.key:
            raise ConcurrentUpdate('Concurrent update')
        if r.status_code not in (200,201):raise RuntimeError('Storage write declined: '+str(r.status_code))

    def save(self):
        if self.test:return
        data=self.path.read_bytes()
        if len(data)>16000000:raise RuntimeError('Database capacity reached')
        if self.use_postgres:
            if data!=self.before:self.persist(data)
            return
        if data!=self.before:self.upload(self.key,data,self.etag)
active_store=Snapshot()
