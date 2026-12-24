#!/usr/bin/env python3
"""Optional Maia-3 UCI bridge for the desktop host, with no network API."""
import argparse, os, queue, re, shutil, subprocess, threading, time
from pathlib import Path

class UCI:
    def __init__(self, command):
        self.proc=subprocess.Popen(command, stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
        self.q=queue.Queue()
        threading.Thread(target=self.read,daemon=True).start()
        try:
            self.command('uci')
            self.wait('uciok',20)
            self.command('isready')
            self.wait('readyok',180)
        except Exception:
            self.close()
            raise
    def read(self):
        for line in self.proc.stdout:
            self.q.put(line.strip())
        self.q.put(None)
    def wait(self, prefix, seconds):
        until=time.monotonic()+seconds
        while time.monotonic()<until:
            try:
                line=self.q.get(timeout=max(.01,until-time.monotonic()))
            except queue.Empty:
                break
            if line is None:raise RuntimeError('Maia terminó de forma inesperada.')
            if line.startswith(prefix):return line
        raise TimeoutError('Tiempo de espera agotado en Maia.')
    def command(self,s):
        print(s,file=self.proc.stdin,flush=True)
    def predict(self,request):
        words=request.split()
        if not words or not words[0].isdigit() or not 600<=int(words[0])<=2600:raise ValueError('Nivel inválido')
        if len(words)>601 or not all(re.fullmatch(r'[a-h][1-8][a-h][1-8][nbrq]?',s) for s in words[1:]):raise ValueError('Movimiento inválido')
        self.command('setoption name Elo value '+words[0])
        self.command('position startpos'+(' moves '+' '.join(words[1:]) if len(words)>1 else ''))
        self.command('go nodes 1')
        ans=self.wait('bestmove ',30).split()[1]
        return ans if re.fullmatch('[a-h][1-8][a-h][1-8][nbrq]?',ans) else '-'
    def close(self):
        try:
            self.command('quit')
            self.proc.wait(timeout=2)
        except (OSError,subprocess.TimeoutExpired):
            self.proc.kill()
            self.proc.wait()

def main():
    parser=argparse.ArgumentParser(description='Abre Ajedrez Abierto con un motor Maia-3 UCI instalado localmente.')
    parser.add_argument('--motor',default='maia3-5m',help='Nombre o ruta al ejecutable Maia-3, sin argumentos')
    args=parser.parse_args()
    path=Path(__file__).resolve().parent
    name='AjedrezAbierto.exe' if os.name=='nt' else 'AjedrezAbierto'
    host=next((p for p in [path/name,path.parent/'build'/name] if p.is_file()),None)
    engine=shutil.which(args.motor)
    if not engine:parser.error('Instala Maia-3 y descarga sus pesos antes de usar este adaptador.')
    if not host:parser.error('Falta el ejecutable de Ajedrez Abierto.')
    print('Iniciando Maia. Si los pesos no están en caché, el motor puede descargarlos.',flush=True)
    uci=UCI([engine])
    try:
        with subprocess.Popen([str(host)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,env=dict(os.environ,AJEDREZ_MAIA='1')) as app:
            for request in app.stdout:
                try:result=uci.predict(request)
                except (RuntimeError,OSError,ValueError) as e:
                    print(e);result='-'
                    uci.close()
                print(result,file=app.stdin,flush=True)
    finally:uci.close()
if __name__=='__main__':main()
