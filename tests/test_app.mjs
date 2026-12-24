import { readFileSync } from 'node:fs'
// Exercise control flow with an in-memory document and the real Stockfish adapter.
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import './test_chess.mjs'
let data={},pv=0,errors=[],events={}
let nodes={}
const get=q=>nodes[q]??(nodes[q]={innerHTML:'',textContent:'',classList:{toggle(){}},style:{},showModal(){this.open=true},close(){this.open=false},querySelector:get})
global.document={querySelector:s=>s==='.moves .current'?null:get(s),querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn}
global.fetch=async (path,opts={})=>{
  if(path.endsWith('/vendor/stockfish.wasm'))return new Response(readFileSync('ui/vendor/stockfish.wasm'),{headers:{'Content-Type':'application/wasm'}})
  if(path==='profile')return {ok:true,json:async()=>structuredClone(data)}
  if(path==='engines')return {ok:true,text:async()=>'stockfish'}
  if(path.startsWith('save/')){
    if(path!=='save/'+pv)errors.push(path)
    pv++;data=JSON.parse(opts.body)
    assert.equal(data.rev,pv)
    return {ok:true}
  }
  if(path.startsWith('https://lichess.org/api/games/user/')){
    assert.match(path,/ongoing=false/)
    const record={id:'abcdef12',players:{white:{user:{id:'sample'}}},variant:'standard',status:'mate',pgn:'1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'}
    return {ok:true,text:async()=>JSON.stringify(record)+'\n'+JSON.stringify({...record,id:'abcdef34',status:'started'})}
  }
  throw Error(path)
}
const send=async dataset=>{
  await events.click({target:{closest:()=>({dataset})}})
  await sleep(1)
}
const click=v=>send({do:v})
const page=v=>send({page:v})
const move=async (a,b)=>{await send({sq:a});await send({sq:b})}
const has=str=>assert.ok(get('#app').innerHTML.includes(str),get('#app').innerHTML.slice(-550)+' '+get('#notice').textContent)
await import('../ui/app.js')
await sleep(5)
has('Mate en una')
assert.equal(get('#board').innerHTML.match(/data-sq=/g).length,64)
await move('c3','d5')
has('¡Correcto!')
await click('next');await click('hint');await click('solution');await page('stats')
has('50%')
await page('play');get('#color').value='w';get('#level').value='3';get('#engine').value='sf'
await click('start');await move('e2','e4')
for(let i=0;i<100&&data.session?.moves.length!==2;i++)await sleep(50)
has('Tu turno');assert.equal(data.session.moves.length,2)
await click('assist');has('Valoración')
await click('undo');assert.equal(data.session.moves.length,0)
await click('resign');await click('confirm');await page('library')
await click('import');get('#pgn').value='1. f3 e5 2. g4 Qh4# 0-1';get('#side').value='w'
await click('load');assert.equal(data.games.length,1)
await click('open:0');await click('scan');has('Practicar esta posición')
await click('mine');await click('solution')
assert.equal(data.custom.length,1)
await page('library');await click('lichess');get('#user').value='Sample'
get('.primary').isConnected=true;await click('fetch')
assert.equal(data.games.length,2);assert.equal(data.games[0].id,'li-abcdef12')
await page('stats');has('3</b><small>Ejercicios')
assert.deepEqual(errors,[])
console.log('Control flow OK: practice, play, hint, undo, PGN review, mistake drill, progress, mocked Lichess feed')
