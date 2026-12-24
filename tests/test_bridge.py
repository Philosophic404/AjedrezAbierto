from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'tools'))
from maia import UCI
mock="""import sys
for line in sys.stdin:
    if line.startswith('uci'):print('uciok',flush=True)
    if line.startswith('isready'):print('readyok',flush=True)
    if line.startswith('setoption'):assert 'Elo value 1000' in line
    if line.startswith('position'):assert 'startpos moves e2e4' in line
    if line.startswith('go'):print('bestmove e7e5',flush=True)
    if line.startswith('quit'):break"""
engine=UCI([sys.executable,'-c',mock])
try:
    assert engine.predict('1000 e2e4')=='e7e5'
    try:engine.predict('1000 e2e4 quit')
    except ValueError:pass
    else:raise AssertionError('unexpected input accepted')
finally:engine.close()
print('Optional UCI bridge OK with a test double')
