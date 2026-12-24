import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {Chess} from '../ui/vendor/chess.js'
import {puzzles,play,plan,mark,readPGN,notation,adapt,replay} from '../ui/coach.js'
import {stockfish,cancel} from '../ui/engine.js'
for(const p of puzzles){
  assert.ok(p.answers.includes(p.move),p.id)
  for(const m of p.answers){
    const g=new Chess(p.fen)
    assert.ok(play(g,m),p.id)
    if(p.topic==='Mate en una')assert.ok(g.in_checkmate())
  }
}
const profile={skills:{},days:{},cards:{}}
const task=plan(puzzles,profile)
assert.equal(task.id,'base0')
mark(profile,task,true,false,1000)
assert.equal(profile.cards[task.id].due,86401000)
assert.notEqual(plan(puzzles,profile,null,2000).id,task.id)
mark(profile,task,true,true,3000)
assert.equal(profile.cards[task.id].streak,0)
assert.deepEqual(profile.skills[task.topic],[1,2])
assert.equal(adapt(3,[1,1,1,0]),4)
assert.equal(adapt(1,[0,0,0,0]),1)
assert.equal(adapt(8,[1,.5,0,.5]),8)
assert.throws(()=>readPGN('1. a4 *'))
assert.throws(()=>readPGN('1. e5 f5 1-0'))
const pgn=readPGN('1. f3 e5 2. g4 Qh4# 0-1')
assert.deepEqual(readPGN(notation(pgn)).moves,pgn.moves)
assert.equal(replay(pgn.moves).in_checkmate(),true)
assert.ok(replay('e2e4 a7a6 e4e5 d7d5 e5d6'.split(' ')).get('d6'))
assert.ok(replay('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1'.split(' ')).get('f1'))
const require=createRequire(import.meta.url)
global.fetch=undefined
const factory=require('node:module')
const entry=resolve('ui/vendor/stockfish.js')
const module=new factory.Module(entry)
module.filename=entry
module._compile(readFileSync(entry,'utf8'),entry)
const createEngine=module.exports
global.Worker=class {
  constructor(){
    const fetchFn=global.fetch;global.fetch=undefined;this.engine=createEngine(resolve('ui/vendor/stockfish.wasm'))
    global.fetch=fetchFn
    this.engine.onmessage=data=>{if(this.onmessage)queueMicrotask(()=>this.onmessage?.({data}))}
  }
  terminate(){this.onmessage=null}
  postMessage(data){this.engine.postMessage(data,true)}
}
for(const [fen,move] of [[puzzles[0].fen,'c3d5'],[replay(pgn.moves.slice(0,3)).fen(),'d8h4']]){
  const result=await stockfish(fen,{pv:3,depth:7})
  assert.equal(result.best,move)
  assert.equal(result.lines[0].kind,'mate')
  assert.equal(result.lines[0].value,1)
}
const result=await stockfish(new Chess().fen(),{level:4,depth:6})
assert.ok(play(new Chess(),result.best))
cancel()
console.log('Chess tests OK: '+puzzles.length+' puzzles, PGN, adaptation, castling, en passant, Stockfish WASM and UCI')
