"""Host integration tests, runnable on Linux and Windows without a GUI."""
from contextlib import contextmanager
import os, pathlib, subprocess, urllib.request as req, urllib.error, urllib.parse, tempfile, sys, json
from pathlib import Path
exe=Path(sys.argv[1] if len(sys.argv)>1 else 'build/AjedrezAbierto'+('.exe' if os.name=='nt' else '')).resolve()
@contextmanager
def host(directory,maia=False):
    p=subprocess.Popen([str(exe)],env=dict(os.environ,HOME=directory,LOCALAPPDATA=directory,AJEDREZ_HEADLESS='1',AJEDREZ_MAIA='1' if maia else '0'),stderr=subprocess.PIPE,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    try:
        assert b'Ajedrez Abierto' in p.stderr.readline()
        url=p.stderr.readline().decode().strip()
        assert url.startswith('http://127.0.0.1:')
        def request(route,data=None,custom=None,code=200):
            headers={'Origin':url.split('/',3)[0]+'//'+url.split('/')[2],'X-Ajedrez':'1'}
            if custom:headers.update(custom)
            try:
                with req.urlopen(req.Request(url+route,data,headers=headers),timeout=5) as r:
                    assert r.status==code
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code!=code:raise
                return e.read()
        yield request,p
        assert request('quit',b'')==b'ok'
        assert p.wait(timeout=3)==0
    finally:
        if p.poll() is None:p.kill();p.wait()
with tempfile.TemporaryDirectory() as tmp:
    with host(tmp) as (get,p):
        assert get('profile')==b'{}'
        for f in pathlib.Path('ui').rglob('*'):
            if f.is_file():assert get('' if f.name=='index.html' else str(f.relative_to('ui').as_posix()))==f.read_bytes(),f
        assert get('engines')==b'stockfish'
        get('save/0',b'{}',{'Origin':'https://example.com'},403)
        get('profile',None,{'Host':'attacker.invalid'},403)
        get('notfound',code=404)
        get('save/0',b'error',code=400)
        data=json.dumps(dict(rev=1,nombre='Peón',history='abcd'*30000),ensure_ascii=False).encode()
        assert get('save/0',data)==b'ok'
        get('save/0',b'{}',code=409)
        assert get('profile')==data
    with host(tmp,True) as (get,p):
        assert get('profile')==data
        assert get('engines')==b'maia'
        p.stdin.write(b'e7e5\n');p.stdin.flush()
        assert get('maia',b'1200 e2e4')==b'e7e5'
        assert p.stdout.readline().strip()==b'1200 e2e4'
        get('maia',b'1000\nquit',code=400)
    print('Host tests OK: assets, request restrictions, SQLite persistence and optional bridge')
