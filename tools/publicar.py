"""Publish a clean copy with the two prebuilt archives via the authenticated gh CLI."""
from pathlib import Path
import subprocess as sp, shutil, hashlib, os, sys, tempfile
root=Path(__file__).resolve().parent.parent
def run(*args,cwd=root,output=False):
    if output:return sp.check_output(args,cwd=cwd,text=True).strip()
    sp.run(args,cwd=cwd,check=True)
def main():
    if not all(shutil.which(cmd) for cmd in ('git','gh')):sys.exit('Instala Git y GitHub CLI primero.')
    if sp.run(['gh','auth','status','--hostname','github.com'],stdout=sp.DEVNULL,stderr=sp.DEVNULL).returncode:
        run('gh','auth','login','--hostname','github.com','--web','--git-protocol','https')
    login=run('gh','api','user','--jq','.login',output=True)
    if login!='Philosophic404':sys.exit('Selecciona la cuenta Philosophic404 en GitHub CLI.')
    repo=login+'/AjedrezAbierto'
    files=[root/'dist'/'SHA256SUMS.txt']
    for line in files[0].read_text().splitlines():
        digest,filename=line.split()
        if Path(filename).name!=filename:sys.exit('Ruta de paquete no permitida.')
        item=root/'dist'/filename
        if hashlib.sha256(item.read_bytes()).hexdigest()!=digest:sys.exit('No coincide la suma SHA-256 de '+filename)
        files.append(item)
    if len(files)!=3:sys.exit('Faltan los archivos de distribución.')
    with tempfile.TemporaryDirectory() as tmp:
        work=Path(tmp)
        for name in ['README.md','LICENSE','NOTICE.md','Makefile','package.json','.gitignore','.gitattributes']:
            shutil.copy2(root/name,work/name)
        for name in ['src','ui','tools','docs','tests']:
            for f in (root/name).rglob('*'):
                if f.is_file() and not f.is_symlink() and f.suffix in {'.md','.py','.c','.json','.js','.mjs','.wasm','.html','.css','.ttf','.LICENSE'}:
                    dest=work/f.relative_to(root)
                    dest.parent.mkdir(exist_ok=True,parents=True);shutil.copy2(f,dest)
        (work/'dist').mkdir()
        for item in files:shutil.copy2(item,work/'dist'/item.name)
        run('git','init','-b','main',cwd=work)
        run('git','add','--all',cwd=work)
        run('git','-c','user.name='+login,'-c','user.email=265384756+'+login+'@users.noreply.github.com','commit','-m','Ajedrez Abierto 0.1.0 para Linux y Windows',cwd=work)
        run('gh','repo','create',repo,'--public','--description','Entrenador personal de ajedrez offline con Stockfish y práctica adaptativa',cwd=work)
        run('git','remote','add','origin','https://github.com/'+repo+'.git',cwd=work)
        run('git','-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','origin','main',cwd=work)
        run('gh','release','create','v0.1.0','--repo',repo,'--target','main','--prerelease','--title','Ajedrez Abierto 0.1.0','--notes','Vista previa para Linux y Windows x64. Stockfish 11 integrado. Maia-3 opcional. Consulta docs/pruebas.md.',*map(str,files),cwd=work)
        run('gh','release','view','v0.1.0','--repo',repo,'--json','url,assets')
if __name__=='__main__':main()
