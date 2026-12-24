"""Build two portable archives, each with a full source snapshot."""
from pathlib import Path
import hashlib, io, os, stat, zipfile, gzip, tarfile
root=Path(__file__).resolve().parent.parent
os.chdir(root)
out=Path('dist')
out.mkdir(exist_ok=True)
sourcefiles=[Path(p) for p in ['.gitattributes','.gitignore','LICENSE','NOTICE.md','README.md','Makefile','package.json']]
for d in ['docs','src','tools','tests','ui']:
    sourcefiles.extend(sorted(p for p in Path(d).rglob('*') if p.is_file() and p.suffix in {'.md','.json','.py','.c','.js','.mjs','.wasm','.LICENSE','.ttf','.css','.html'}))

def makezip(files):
    data=io.BytesIO()
    with zipfile.ZipFile(data,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,entry in files.items():
            info=zipfile.ZipInfo(name,(2026,12,24,0,0,0));info.external_attr=(stat.S_IFREG|0o644)<<16
            z.writestr(info,entry,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    return data.getvalue()

source=makezip({'AjedrezAbierto/'+str(f.as_posix()):f.read_bytes() for f in sourcefiles})
Path('build/Fuente.zip').write_bytes(source)
shared={'Fuente.zip':source,'LEEME.md':Path('README.md').read_bytes(),'LICENSE':Path('LICENSE').read_bytes(),'NOTICE.md':Path('NOTICE.md').read_bytes(),'maia.py':Path('tools/maia.py').read_bytes()}
for p in sorted(Path('ui/vendor').glob('*.LICENSE')):shared[p.name]=p.read_bytes()
linux='AjedrezAbierto-0.1.0-linux-x86_64.tar.gz'
windows='AjedrezAbierto-0.1.0-windows-x64.zip'
files={'AjedrezAbierto':Path('build/AjedrezAbierto').read_bytes(),**shared}
with (out/linux).open('wb') as stream,gzip.GzipFile(filename='',mode='wb',fileobj=stream,mtime=0) as g,tarfile.open(mode='w',fileobj=g) as t:
    for name,data in files.items():
        info=tarfile.TarInfo('AjedrezAbierto/'+name);info.size=len(data)
        info.mode=0o755 if name=='AjedrezAbierto' else 0o644
        t.addfile(info,io.BytesIO(data))
files={'AjedrezAbierto.exe':Path('build/AjedrezAbierto.exe').read_bytes(),**shared}
(out/windows).write_bytes(makezip({'AjedrezAbierto/'+k:v for k,v in files.items()}))
(out/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256((out/f).read_bytes()).hexdigest()+'  '+f+'\n' for f in (linux,windows)))
print((out/'SHA256SUMS.txt').read_text())
