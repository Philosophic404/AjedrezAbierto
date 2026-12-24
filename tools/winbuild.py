"""Build the x64 Windows host from Linux with GNU GCC, LLVM and GNU ld."""
import ctypes as c
import re, subprocess as sp, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from ctypes.util import find_library

ll=c.CDLL(find_library('LLVM-19') or 'libLLVM-19.so')
P,S,I=c.c_void_p,c.c_char_p,c.c_int
def call(name,res,*args):
    f=getattr(ll,'LLVM'+name)
    f.argtypes=[a[0] for a in args]
    f.restype=res
    return f(*[a[1] for a in args])
for name in ('TargetInfo','Target','TargetMC','AsmParser','AsmPrinter'):
    call('InitializeX86'+name,None)
triple=b'x86_64-w64-windows-gnu'
target=P()
err=S()
assert not call('GetTargetFromTriple',I,(S,triple),(P,c.byref(target)),(P,c.byref(err))),err.value
tm=call('CreateTargetMachine',P,(P,target),(S,triple),(S,b'generic'),(S,b''),(I,2),(I,0),(I,0))
def assemble(asm,path):
    m=call('ModuleCreateWithName',P,(S,b'host'))
    call('SetTarget',None,(P,m),(S,triple))
    call('SetModuleInlineAsm2',None,(P,m),(S,asm.encode()),(c.c_size_t,len(asm.encode())))
    assert not call('TargetMachineEmitToFile',I,(P,tm),(P,m),(S,str(path).encode()),(I,1),(P,c.byref(err))),err.value
    call('DisposeModule',None,(P,m))

def compile_host(src,dest,libs,assets=''):
    with TemporaryDirectory() as tmp:
        work=Path(tmp)
        cmd=['gcc','-std=c11','-Os','-Wall','-Wextra','-Werror','-Wframe-larger-than=2048','-Ibuild','-fshort-wchar','-D_WIN32','-fno-toplevel-reorder','-mabi=ms','-mno-red-zone','-fpie','-ffreestanding','-fno-asynchronous-unwind-tables','-fno-stack-protector','-fno-ident','-fno-jump-tables','-S',src,'-o','-']
        asm=sp.check_output(cmd,text=True)
        asm=re.sub(r'^\s*\.(?:file|type|size|local|section\s+\.note).*$','',asm,flags=re.M)
        asm=re.sub(r'^\s*\.section\s+\.rodata.*$',r'\n.section .rdata,"dr"',asm,flags=re.M)
        asm=asm.replace('@PLT','').replace('.string\t','.asciz\t')
        asm=re.sub(r'^\s*\.comm\s+(\w+),(\d+),(\d+)\s*$',r'\n.bss\n.balign \3\n\1:\n.zero \2\n',asm,flags=re.M)
        assemble(asm+'\n'+assets,work/'host.o')
        imports=[]
        for dll,names in libs.items():
            # Generate import libraries using stand-in symbols. Only the import
            # archives are linked. No replacement system DLL is packaged.
            deffile=work/(dll+'.def')
            deffile.write_text('LIBRARY '+dll+'.dll\nEXPORTS\n'+'\n'.join(names.split())+'\n')
            assemble('.text\n'+''.join(f'.globl {n}\n{n}: ret\n' for n in names.split()),work/'stub.o')
            implib=work/(dll+'.a')
            sp.run(['ld','-mi386pep','--dll','--out-implib',implib,'-o',work/(dll+'.dll'),work/'stub.o',deffile],check=True)
            imports.append(implib)
        sp.run(['ld','-mi386pep','--no-insert-timestamp','--subsystem','console','--entry','start','--nxcompat','--dynamicbase','-s','-o',dest,work/'host.o',*imports],check=True)

if __name__=='__main__':
    import json
    compile_host('src/host.c','build/AjedrezAbierto.exe',json.loads(Path('src/imports.json').read_text()),Path('build/assets.win.s').read_text())
