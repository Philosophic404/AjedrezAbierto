// SPDX-License-Identifier: AGPL-3.0-only
// Serialize UCI requests. Terminating the worker cancels its pending search.
let active=null,worker=null
export function cancel(){
  if(worker)worker.terminate()
  worker=null
  if(active)active(new Error('cancelado'))
}
export function stockfish(fen,{level=20,depth=9,pv=1,moves=''}={}){
  if(active)cancel()
  if(!worker)worker=new Worker('vendor/stockfish.js')
  const engine=worker
  return new Promise((resolve,reject)=>{
    const lines=new Map()
    const timer=setTimeout(()=>fail(new Error('Stockfish tardó demasiado. Inténtalo de nuevo.')),20000)
    function fail(e){
      clearTimeout(timer);engine.terminate();if(worker===engine)worker=null
      if(active===fail)active=null
      reject(e)
    }
    active=fail
    engine.onerror=()=>fail(Error('No se pudo cargar Stockfish. Comprueba WebAssembly en el navegador.'))
    engine.onmessage=event=>{
      const msg=String(event.data)
      if(msg==='uciok'){
        for(const s of ['setoption name Hash value 16','setoption name Contempt value 0','setoption name Skill Level value '+level,'setoption name MultiPV value '+pv,'isready'])engine.postMessage(s)
      }else if(msg==='readyok'){
        engine.postMessage(moves?'position startpos moves '+moves:'position fen '+fen)
        engine.postMessage('go depth '+depth)
      }else if(msg.startsWith('info ')){
        const m=msg.match(/multipv (\d+) score (cp|mate) (-?\d+) .*?\bpv ([a-h][1-8][a-h][1-8][qrbn]?)(?: ([a-h][1-8][a-h][1-8][qrbn]?))?/)
        if(m)lines.set(+m[1],{kind:m[2],value:+m[3],move:m[4],reply:m[5]})
      }else if(msg.startsWith('bestmove ')){
        clearTimeout(timer);active=null;engine.onmessage=null;engine.onerror=null
        resolve({best:msg.split(/\s+/)[1],lines:[...lines.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1])})
      }
    }
    engine.postMessage('uci')
  })
}
