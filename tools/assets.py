"""Embed each local asset in both executables as read-only data."""
from pathlib import Path
import json
out=Path('build')
out.mkdir(exist_ok=True)
types={'js':'text/javascript; charset=utf-8','html':'text/html; charset=utf-8','css':'text/css','wasm':'application/wasm','ttf':'font/ttf','svg':'image/svg+xml','LICENSE':'text/plain; charset=utf-8'}
asm=''
header="static int asset(Sock s,const char *path){\n"
for i,f in enumerate(sorted(Path('ui').rglob('*'))):
    if not f.is_file():continue
    name=str(f.relative_to('ui'))
    path='' if name=='index.html' else name
    assert all(c.isalnum() or c in './-_' for c in name)
    asset='asset_'+str(i)
    asm+=f'.globl {asset}\n{asset}:\n.incbin "{f}"\n'
    mime=types[name.split('.')[-1]]
    header+=f'extern const char {asset}[];\nif(eq(path,{json.dumps(path)})){{response(s,200,"{mime}",{asset},{f.stat().st_size});return 1;}}\n'
(out/'routes.h').write_text(header+'return 0;}\n')
(out/'assets.win.s').write_text('.section .rdata,"dr"\n'+asm)
(out/'assets.s').write_text('.section .rodata\n'+asm+'.section .note.GNU-stack,"",@progbits\n')
