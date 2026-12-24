// SPDX-License-Identifier: AGPL-3.0-only
import { Chess } from './vendor/chess.js'
export const initial=new Chess().fen()
export function uci(m){return m.from+m.to+(m.promotion||'')}
export function play(g,s){
  if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s))return null
  return g.move({from:s.slice(0,2),to:s.slice(2,4),promotion:s[4]||'q'})
}
export function replay(moves){
  const g=new Chess()
  for(const m of moves) if(!play(g,m))throw Error('Jugada ilegal en la partida.')
  return g
}
const fromSan=seq=>{
  const g=new Chess()
  for(const m of seq.split(' '))if(!g.move(m))throw Error(m)
  return g.fen()
}
const lessons=[
  [fromSan('e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 Nxe5 Bxd1 Bxf7+ Ke7'),'Mate en una','c3d5','Observa las casillas de escape de e7. ¿Qué caballo puede dar jaque?','El caballo de d5 da mate. El alfil de f7 y el caballo de e5 controlan las vías de escape.'],
  ['4k3/8/8/3q4/8/8/6P1/3R2K1 w - - 0 1','Material','d1d5','Busca una pieza de gran valor sin protección.','La torre captura la dama indefensa en la columna d.'],
  ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1','Mate en una','d1d8','Los peones de f7, g7 y h7 encierran al rey.','La torre da mate en la última fila. Los tres peones impiden que el rey escape.'],
  ['r3k3/8/8/1N6/8/8/7P/4K3 w - - 0 1','Ataque doble','b5c7','Busca un jaque que ataque también una torre.','Desde c7 el caballo ataca al rey y la torre de a8.'],
  [fromSan('e4 e5 Qh5 Nc6 Bc4 Nf6'),'Mate en una','h5f7','Hay dos piezas blancas apuntando a f7.','La dama entra en f7 apoyada por el alfil de c4. El rey no puede capturarla.'],
  ['5k2/8/8/8/2q5/8/2R5/6K1 w - - 0 1','Material','c2c4','Comprueba qué pieza puedes capturar sin recibir una recaptura.','La dama en c4 se encuentra sin defensa.'],
  ['7k/5Q2/6K1/8/8/8/8/8 w - - 0 1','Mate en una','f7g7','Acerca la dama al rey con apoyo de tu propio rey.','El rey blanco protege la dama. El jaque elimina todas las casillas de escape.'],
  [fromSan('f3 e5 g4'),'Mate en una','d8h4','La diagonal que llega al rey blanco ha quedado abierta.','La dama da jaque por la diagonal h4–e1. Las blancas no pueden interponer ninguna pieza.'],
  ['4k3/6p1/8/8/1n6/8/8/R3K3 b - - 0 1','Ataque doble','b4c2','Busca un jaque de caballo que ataque también la torre.','El salto a c2 ataca al rey y la torre de a1 a la vez.'],
  ['3q2k1/6pp/8/3R4/8/8/6PP/6K1 b - - 0 1','Material','d8d5','Revisa las capturas disponibles en la columna d.','La dama puede capturar la torre sin perder material.'],
  ['2r1k3/8/8/8/8/8/5PPP/6K1 b - - 0 1','Mate en una','c8c1','El rey blanco no puede salir de su primera fila.','La torre da mate en c1. Los peones blancos bloquean la salida de su propio rey.'],
  ['7k/P7/8/8/8/8/8/6K1 w - - 0 1','Promoción','a7a8q','¿Qué pieza puedes conseguir al llegar a la octava fila?','La nueva dama da jaque y permite ganar el final.'],
  ['4k3/8/8/8/8/7K/1p6/8 b - - 0 1','Promoción','b2b1q','Avanza el peón pasado hasta el final.','La promoción a dama deja una ventaja decisiva.']
]
export const puzzles=lessons.map(([fen,topic,move,hint,why],i)=>{
  const game=new Chess(fen)
  const answers=topic==='Mate en una'?game.moves({verbose:true}).filter(m=>m.san.endsWith('#')).map(uci):[move]
  return {id:'base'+i,fen,topic,answers,hint,why,move}
})
export function plan(items,profile,previous,now=Date.now()){
  const rank=p=>{
    const entry=profile.cards[p.id], t=profile.skills[p.topic]||[0,0]
    const familiar=(t[0]+2)/(t[1]+4)
    return (entry?.due>now?-100:0)+(entry?.due<=now?4:0)+(p.id===previous?-200:0)
        +(p.custom?1.5:0)-familiar-(entry?.tries||0)*.03
  }
  return [...items].sort((a,b)=>rank(b)-rank(a))[0]
}
export function mark(profile,p,correct,help,now=Date.now()){
  const c=profile.cards[p.id]||{streak:0,tries:0}
  const clean=correct&&!help
  c.streak=clean?Math.min(c.streak+1,5):0
  c.tries++
  c.due=now+[0,1,3,7,14,30][c.streak]*86400000+(clean?0:600000)
  profile.cards[p.id]=c
  const stats=profile.skills[p.topic]||[0,0]
  stats[0]+=clean?1:0;stats[1]++
  profile.skills[p.topic]=stats
  const day=new Date(now).toLocaleDateString('sv-SE')
  profile.days[day]=(profile.days[day]||0)+1
  return c
}
export function adapt(level,results){
  if(results.length<4)return level
  const mean=results.slice(-4).reduce((x,y)=>x+y,0)/4
  return Math.max(1,Math.min(10,level+(mean>=.75?1:mean<=.25?-1:0)))
}
export function readPGN(source,side='w'){
  const pgn=source.trim().replace(/\r/g,'')
  if(!pgn||pgn.length>50000||/^\[(?:FEN|SetUp|Variant(?! "Standard")) /im.test(pgn)||pgn.includes('\u0000'))throw Error('Usa una partida estándar desde la posición inicial.')
  const g=new Chess()
  if(!g.load_pgn(pgn,{sloppy:true}))throw Error('No pude leer las jugadas de este PGN.')
  const header=g.header(), moves=g.history({verbose:true}).map(uci)
  if(moves.length<1||moves.length>600)throw Error('Se admiten entre 1 y 600 medias jugadas.')
  const result=pgn.match(/(1-0|0-1|1\/2-1\/2)\s*$/)?.[1]||header.Result
  if(!['1-0','0-1','1/2-1/2'].includes(result))throw Error('Solo se admiten partidas terminadas con resultado.')
  replay(moves)
  return {moves,side,result,white:(header.White||'Blancas').slice(0,55),black:(header.Black||'Negras').slice(0,55),date:header.Date||new Date().toLocaleDateString('es-EC')}
}
export function notation(record){
  const g=replay(record.moves)
  const tag=v=>String(v).replace(/["\\\r\n]/g,' ')
  g.header('Event','Ajedrez Abierto','White',tag(record.white),'Black',tag(record.black),'Result',record.result)
  return g.pgn()
}
export function asScore(row){
  if(!row)return 0
  return row.kind==='mate'?Math.sign(row.value)*(100000-Math.abs(row.value)):row.value
}
export function formatScore(row){
  if(!row)return '—'
  return row.kind==='mate'?'M'+row.value:(row.value>0?'+':'')+(row.value/100).toFixed(2)
}
export function san(g,move){
  const m=play(g,move)
  if(!m)return '—'
  g.undo()
  return m.san
}
