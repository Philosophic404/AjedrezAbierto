// SPDX-License-Identifier: AGPL-3.0-only
import {Chess} from './vendor/chess.js'
import {puzzles, play, replay, uci, plan, mark, adapt, readPGN, notation, asScore, formatScore, san} from './coach.js'
import {stockfish,cancel} from './engine.js'

const $=s=>document.querySelector(s), root=$('#app'), modal=$('#modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const sideName=s=>s==='w'?'Blancas':'Negras'
const btn=(text,key,cls='secondary',disabled=false)=>`<button class="${cls}" data-do="${key}" ${disabled?'disabled':''}>${text}</button>`
const post=(route,body='')=>fetch(route,{method:'POST',body,headers:{'X-Ajedrez':'1'}})
const defaults=()=>({rev:0,version:1,cards:{},skills:{},days:{},games:[],custom:[],results:[],level:3,session:null})
let profile,maia=false,page='train',game=new Chess(),flip=false,selected=null,hintSquare=null,lastMove='',epoch=0
let task,helped=false,solved=false,feedback='',busy=false,review,index=0,assessment='',saveQueue=Promise.resolve(),failed=false
function notice(message){$('#notice').hidden=!message;$('#notice').textContent=message}
function save(){
  if(failed)return
  const old=profile.rev++
  const data=JSON.stringify(profile)
  saveQueue=saveQueue.then(async()=>{
    if(failed)return
    const r=await post('save/'+old,data)
    if(!r.ok)throw Error(r.status===409?'Hay otra sesión abierta. Recarga para ver los datos más recientes.':'No se pudo guardar el perfil. Exporta una copia desde Progreso.')
  }).catch(e=>{failed=true;notice(e.message+' Los cambios nuevos no se guardarán.')})
}
function popup(html){modal.innerHTML='<div class="stack">'+html+'</div>';if(!modal.open)modal.showModal()}
function close(){modal.close()}
function download(filename,text,type){
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([text],{type}))
  link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function today(){return profile.days[new Date().toLocaleDateString('sv-SE')]||0}
function intro(section,title,extra=''){
  return `<div class="intro"><div><span class="eyebrow">${section}</span><h1>${title}</h1></div>${extra}</div>`
}
function panel(head,body){
  root.innerHTML=head+`<div class="layout"><div><div id="board" role="group" aria-label="Tablero de ajedrez" class="board"></div><div class="under"><span><i class="turn ${game.turn()}"></i>${game.game_over()?'Fin de la posición':'Juegan '+sideName(game.turn()).toLowerCase()}</span>${btn('↻ &nbsp; Girar tablero','flip','')}</div></div><aside class="stack">${body}</aside></div>`
  board()
}
function board(){
  const container=$('#board');if(!container)return
  const options=selected?game.moves({square:selected,verbose:true}):[]
  const letters='abcdefgh',glyphs='kqrbnp',names={k:'rey',q:'dama',r:'torre',b:'alfil',n:'caballo',p:'peón'}
  let html=''
  for(let i=0;i<64;i++){
    const file=flip?7-i%8:i%8, rank=flip?1+Math.floor(i/8):8-Math.floor(i/8)
    const sq=letters[file]+rank,piece=game.get(sq),t=piece?glyphs.indexOf(piece.type):-1
    const cls=[(file+rank)%2?'dark':'',sq===selected?'sel':'',sq===hintSquare?'tip':'',lastMove.slice(0,2)===sq||lastMove.slice(2,4)===sq?'last':'',options.some(o=>o.to===sq)?piece?'take':'dot':''].join(' ')
    const glyph=piece?`<span class="piece ${piece.color==='w'?'white':''}" data-outline="${String.fromCodePoint(9812+t)}">${String.fromCodePoint(9818+t)}</span>`:''
    html+=`<button class="sq ${cls}" data-sq="${sq}" aria-label="${sq} ${piece?names[piece.type]+' '+sideName(piece.color):''}">${i%8===0?'<b>'+rank+'</b>':''}${i>=56?'<i>'+letters[file]+'</i>':''}${glyph}</button>`
  }
  container.innerHTML=html
}
function choose(sq){
  if(busy||page==='review'||(page==='train'&&solved)||(page==='play'&&(!profile.session||game.turn()!==profile.session.side)))return
  if(selected===sq){selected=null;board();return}
  const piece=game.get(sq)
  if(piece?.color===game.turn()){selected=sq;board();return}
  if(!selected)return
  const moves=game.moves({square:selected,verbose:true}).filter(m=>m.to===sq)
  selected=null
  if(!moves.length){board();return}
  if(moves.length>1){
    popup('<h2>Promoción</h2><div class="actions promo">'+moves.map(m=>btn({q:'♛',n:'♞',r:'♜',b:'♝'}[m.promotion],'promote:'+uci(m))).join('')+'</div>'+btn('Cancelar','close',''))
    board();return
  }
  submit(uci(moves[0]))
}
function goto(p){
  epoch++;cancel();page=p;busy=false;selected=hintSquare=null;lastMove='';assessment=''
  if(!failed)notice('')
  document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('on',el.dataset.page===(page==='review'?'library':page)))
  if(p==='train')nextTask()
  if(p==='play'){
    const s=profile.session
    game=replay(s?.moves||[]);flip=s?.side==='b';lastMove=s?.moves.at(-1)||''
    showPlay();if(s&&game.turn()!==s.side)respond()
  }
  if(p==='library')library()
  if(p==='review')showReview()
  if(p==='stats')stats()
}
function nextTask(){
  const items=[...profile.custom,...puzzles]
  task=plan(items,profile,task?.id)
  game=new Chess(task.fen);flip=game.turn()==='b';helped=solved=false
  selected=hintSquare=null;feedback='';lastMove=''
  train()
}
function summary(){
  const all=Object.values(profile.skills)
  const hits=all.reduce((a,b)=>a+b[0],0),n=all.reduce((a,b)=>a+b[1],0)
  return `<div class="darkcard"><span class="eyebrow">Tu recorrido</span><div class="metrics">${[[n,'Ejercicios'],[n?Math.round(hits/n*100)+'%':'—','Sin ayuda'],[profile.games.length,'Partidas']].map(([v,t])=>'<div><b>'+v+'</b><small>'+t+'</small></div>').join('')}</div></div>`
}
function train(){
  const n=today(),personal=task.custom
  const title=personal?'Vuelve a intentarlo':({Material:'Gana material','Ataque doble':'Ataca dos piezas','Promoción':'Corona una dama'}[task.topic]||'Mate en una')
  const goal=`<div class="goal"><b>${n} / 5</b> hoy<div class="track">${Array.from({length:5},(_,i)=>'<i class="'+(i<n?'active':'')+'"></i>').join('')}</div></div>`
  const guide=personal?'Busca una mejora en esta posición de tu partida.':({Material:'Identifica una captura que gane material.',Promoción:'Convierte tu peón pasado en una dama.','Ataque doble':'Da jaque y ataca la torre en la misma jugada.'}[task.topic]||'Encuentra la jugada que deja al rey rival sin escapatoria.')
  panel(intro('Entrenamiento diario',title,goal),`<div class="card stack">
    <div class="status">${personal?'De tus partidas':'Práctica guiada'}</div>
    <h2>${solved?'Solución':sideName(game.turn())+' al turno'}</h2>
    ${feedback||'<p>'+guide+'</p>'}
    ${solved?btn('Siguiente ejercicio &nbsp; →','next','primary full'):btn('Pedir una pista','hint','primary full')+btn('Ver solución','solution','secondary full')}
    <hr><small>${solved?'El próximo repaso se ajustó a tu resultado.':'Selecciona una pieza y luego su casilla de destino.'}</small></div>${summary()}`)
}
function submit(move,reveal=false){
  const m=play(game,move)
  if(!m)return
  lastMove=move;hintSquare=null
  if(page==='train'){
    if(!task.answers.includes(move)&&!(task.topic==='Mate en una'&&game.in_checkmate())){
      game.undo();helped=true;lastMove=''
      feedback='<div class="banner warn"><b>Prueba otra jugada</b><p>'+esc(m.san)+' no es la solución prevista. '+esc(task.hint)+'</p></div>'
    }else{
      solved=true
      mark(profile,task,!reveal,helped);save()
      const alternate=task.move!==move
      feedback='<div class="banner good"><b>'+(reveal?'La jugada era ':helped?'Resuelto con ayuda · ':'¡Correcto! · ')+esc(m.san)+'</b><p>'+esc(alternate?(game.in_checkmate()?'También da mate.':'Stockfish encontró una alternativa de valor similar.'):task.why)+'</p></div>'
    }
    train()
  }else{
    profile.session.moves.push(move)
    if(finishIfOver())return
    save();showPlay();respond()
  }
}
function movesHTML(moves,active=-1){
  const g=new Chess()
  const rows=moves.map((move,i)=>{
    const m=play(g,move)
    return (i%2===0?'<span>'+((i>>1)+1)+'.</span>':'')+(active>=0?btn(esc(m.san),'ply:'+(i+1),active===i+1?'current':''):'<span>'+esc(m.san)+'</span>')
  })
  return '<div class="moves">'+(rows.join('')||'')+'</div>'
}
function revealMove(){
  const m=$('.moves .current')
  if(m)m.parentNode.scrollTop=m.offsetTop-m.parentNode.offsetTop-45
  else if(page==='play'&&$('.moves'))$('.moves').scrollTop=99999
}
function showPlay(){
  const s=profile.session
  const newGame=`<h2>Tu rival</h2><label>Motor<select id="engine"><option value="sf">Stockfish 11</option>${maia?'<option value="maia">Maia-3 local</option>':''}</select></label>
    <label>Juega con<select id="color"><option value="w">Blancas</option><option value="b">Negras</option></select></label>
    <label>Nivel de práctica · <output id="lvl">${profile.level}</output> / 10<input type="range" min="1" max="10" id="level" value="${profile.level}"></label>
    <p>El nivel se ajustará cada cuatro partidas sin ayudas contra el mismo motor.</p>
    ${btn('Comenzar partida','start','primary')}`
  const active=s?`<div class="between"><h3>${s.engine==='maia'?'Maia-3':'Stockfish 11'}</h3><small>Nivel ${s.level} / 10</small></div>
    <h2>${busy?'Calculando…':game.turn()===s.side?'Tu turno':'Turno del motor'}</h2>
    <p>Juegas con ${sideName(s.side).toLowerCase()}${s.assisted?' · Con ayuda':''}</p>
    ${movesHTML(s.moves)}${assessment}
    ${game.turn()!==s.side&&!busy?btn('Reintentar jugada','retry','primary'):''}
    <div class="actions">${btn('Deshacer','undo','secondary',busy||s.moves.length<(s.side==='b'?3:2))}${btn('Pista','assist','secondary',busy||game.turn()!==s.side)}</div>
    ${btn('Abandonar partida','resign','',busy)}`:''
  panel(intro('Práctica local','Partida de entrenamiento'),'<section class="card stack">'+(active||newGame)+'</section>')
  if(!s)$('#level').oninput=()=>$('#lvl').value=$('#level').value
  revealMove()
}
function storeGame(g){
  if(profile.games.some(x=>g.id&&g.id===x.id||x.moves.join()===g.moves.join()&&x.side===g.side&&x.white===g.white&&x.black===g.black&&g.source!=='local'))return false
  g.id=g.id||crypto.randomUUID();profile.games.unshift(g);return true
}
function finishIfOver(resigned=false){
  if(!resigned&&!game.game_over())return false
  const s=profile.session
  const score=resigned?0:game.in_checkmate()?Number(s.side!==game.turn()):.5
  const result=score===.5?'1/2-1/2':(score===1)===(s.side==='w')?'1-0':'0-1'
  const bot=(s.engine==='maia'?'Maia-3':'Stockfish')+' · '+s.level
  const record={...s,result,source:'local',white:s.side==='w'?'Tú':bot,black:s.side==='b'?'Tú':bot,date:new Date().toLocaleDateString('es-EC')}
  if(s.moves.length)storeGame(record)
  if(!s.assisted&&s.moves.length>=4){
    if(profile.lastEngine!==s.engine||profile.level!==s.level)profile.results=[]
    profile.lastEngine=s.engine;profile.results.push(score)
    if(profile.results.length>=4){profile.level=adapt(s.level,profile.results);profile.results=[]}
  }
  profile.session=null;save()
  if(!s.moves.length){goto('play');return true}
  review=record;index=s.moves.length;goto('review');return true
}
async function respond(){
  const token=epoch,s=profile.session
  if(!s||game.turn()===s.side||busy)return
  busy=true;assessment='';showPlay()
  try{
    let move
    if(s.engine==='maia'){
      const r=await post('maia',[600+(s.level-1)*200,...s.moves].join(' '))
      if(!r.ok)throw Error('Maia no está disponible. Comprueba el motor local.')
      move=await r.text()
    }else{
      const result=await stockfish(game.fen(),{level:(s.level-1)*2,depth:Math.min(12,3+s.level),moves:s.moves.join(' ')})
      move=result.best
    }
    if(epoch!==token)return
    if(!play(game,move))throw Error('El motor devolvió una jugada no válida.')
    s.moves.push(move);lastMove=move;busy=false
    if(!finishIfOver()){save();showPlay()}
  }catch(e){if(token===epoch){busy=false;showPlay();notice(e.message)}}
}
function library(){
  root.innerHTML=intro('Biblioteca','Tus partidas','<div class="actions">'+btn('Desde Lichess','lichess')+btn('Importar PGN','import','primary')+'</div>')+
  '<div class="card">'+(profile.games.length?profile.games.map((r,i)=>`<article class="game"><div><h3>${esc(r.white)} · ${esc(r.black)}</h3><small>${esc(r.date)} &nbsp; / &nbsp; ${esc(r.result)} &nbsp; / &nbsp; ${r.moves.length} medias jugadas</small></div><div class="row">${btn('PGN','export:'+i,'')}${btn('Revisar','open:'+i)}</div></article>`).join(''):'<div class="stack"><h2>Tu primera revisión</h2><p>Juega contra el motor o importa una partida terminada. Podrás revisar cada decisión y practicar las posiciones que te costaron más.</p><div>'+btn('Jugar una partida →','play','primary')+'</div></div>')+'</div>'
}
function showReview(){
  game=replay(review.moves.slice(0,index));flip=review.side==='b';lastMove=review.moves[index-1]||''
  panel(intro('Revisión · '+esc(review.result),'Análisis de partida',btn('‹ Partidas','library','secondary')),
    `<div class="card stack"><h3>${esc(review.white)} · ${esc(review.black)}</h3><p>Tu lado · ${sideName(review.side)}</p>
    ${movesHTML(review.moves,index)}
    <div class="actions">${btn('Inicio','ply:0','secondary',!index||busy)}${btn('←','ply:'+(index-1),'secondary',!index||busy)}${btn('→','ply:'+(index+1),'secondary',busy||index>=review.moves.length)}${btn('Fin','ply:'+review.moves.length,'secondary',busy||index>=review.moves.length)}</div>
    ${assessment||'<small>Selecciona una jugada o analiza tus turnos para buscar un ejercicio.</small>'}
    ${busy?btn('Cancelar análisis','stop'):btn('Buscar mi mayor error','scan','primary')+btn('Evaluar posición','evaluate','secondary',game.game_over())}
    </div>`)
  revealMove()
}
function assessText(text){return '<div class="banner">'+text+'</div>'}
async function evaluate(hint=false){
  const token=epoch
  busy=true
  if(hint){profile.session.assisted=true;save();showPlay()}else showReview()
  try{
    const r=await stockfish(game.fen(),{depth:10,pv:2})
    if(token!==epoch)return
    hintSquare=r.best.slice(0,2)
    assessment=assessText('<b>'+sideName(game.turn())+' · '+esc(san(game,r.best))+'</b><p>Valoración para quien mueve · '+formatScore(r.lines[0])+'</p>')
  }catch(e){if(epoch===token)notice(e.message)}
  if(epoch===token){busy=false;if(hint)showPlay();else showReview()}
}
async function scan(){
  const token=epoch, g=new Chess(), record=review
  busy=true;let worst=null
  try{
    for(let i=0;i<record.moves.length;i++){
      const move=record.moves[i]
      if(g.turn()!==record.side){play(g,move);continue}
      index=i;assessment=assessText('Analizando tu jugada '+(1+Math.floor(i/2))+' de '+Math.ceil(record.moves.length/2)+'…');showReview()
      const fen=g.fen(), before=await stockfish(fen,{pv:3,depth:8})
      if(epoch!==token)return
      const played=play(g,move)
      if(move===before.best||!before.lines[0])continue
      let score=before.lines.find(l=>l.move===move)
      if(!score){
        if(g.game_over())score={kind:'cp',value:g.in_checkmate()?100000:0}
        else {
          const after=await stockfish(g.fen(),{depth:8})
          if(epoch!==token)return
          const line=after.lines[0]
          if(!line)continue
          score={kind:line.kind,value:-line.value}
        }
      }
      const best=before.lines[0],loss=asScore(best)-asScore(score)
      if(loss<120||loss<=(worst?.loss||0)||asScore(best)<-600)continue
      const answers=before.lines.filter(l=>l.kind===best.kind&&(best.kind==='mate'?l.value===best.value:asScore(best)-asScore(l)<=40)).map(l=>l.move)
      const phase=new Chess(fen),bestSan=san(phase,best.move)
      const why='Jugaste '+played.san+' ('+formatScore(score)+'). Stockfish prefirió '+bestSan+' ('+formatScore(best)+'). Valores para '+sideName(record.side).toLowerCase()+' a profundidad 8.'
      const task={id:'g'+record.id+'-'+i,topic:'Mis partidas',answers,move:best.move,fen,why,hint:'Considera la pieza de '+best.move.slice(0,2)+'.',custom:true}
      worst={loss,i,task}
    }
    if(epoch!==token)return
    if(worst){
      const p=worst.task
      profile.custom=[p,...profile.custom.filter(x=>x.id!==p.id)]
      save();index=worst.i;assessment=assessText('<b>Jugada '+(1+Math.floor(index/2))+'</b><p>'+esc(p.why)+'</p>')+btn('Practicar esta posición','mine')
    }else assessment=assessText('El análisis breve no detectó una pérdida clara en tus jugadas.')
  }catch(e){if(token===epoch)notice(e.message)}
  if(token===epoch){busy=false;showReview()}
}
function stats(){
  const entries=Object.entries(profile.skills)
  root.innerHTML=intro('Historial local','Tu progreso',btn('Exportar copia','backup'))+
  '<div class="columns"><div class="stack">'+summary()+'<section class="card stack"><h2>Aciertos sin pistas</h2>'+
  (entries.map(([name,[ok,n]])=>`<div><div class="between"><b>${esc(name)}</b><small>${ok} de ${n}</small></div><meter value="${ok}" max="${n}"></meter></div>`).join('')||'<p>Completa tu primer ejercicio para empezar a medir tu progreso.</p>')+
  '<small>Un intento con pista, fallo previo o solución revelada cuenta como práctica asistida.</small></section></div><div class="card stack"><h2>Próximo repaso</h2><p>'+
  (Object.keys(profile.cards).length?esc(new Date(Math.min(...Object.values(profile.cards).map(c=>c.due))).toLocaleString('es-EC')):'Aún no hay repasos programados.')+
  '</p><p>'+profile.custom.length+' ejercicios de tus partidas. Nivel de práctica '+profile.level+' de 10.</p>'+btn('Entrenar','train','primary')+
  '<hr><small>Los datos se guardan en SQLite en este equipo. Importar una copia sustituye el perfil actual.</small>'+btn('Restaurar copia','restore')+
  '<input type="file" id="jsonfile" hidden accept=".json"><small>Ajedrez Abierto 0.1.0 · AGPL-3.0-only<br>Stockfish 11 WASM · chess.js 0.13.4</small></div></div>'
}
function formImport(net){
  popup('<h2>'+(net?'Desde Lichess':'Importar PGN')+'</h2>'+(net?
    '<p>Conecta con lichess.org para descargar hasta diez partidas públicas terminadas. Tu perfil de entrenamiento permanece en este equipo.</p><label>Usuario de Lichess<input id="user" maxlength="30" autocomplete="off"></label>':
    '<label>Una partida estándar ya terminada<textarea id="pgn" rows="7" placeholder="1. e4 e5 2. Nf3 …"></textarea></label><input id="file" type="file" accept=".pgn,.txt"><label>Tu color<select id="side"><option value="w">Blancas</option><option value="b">Negras</option></select></label>')+
    '<small id="error" role="status"></small><div class="actions">'+btn('Cancelar','close')+btn('Importar',net?'fetch':'load','primary')+'</div>')
}
async function importData(net){
  const submit=modal.querySelector('.primary'),error=$('#error')
  submit.disabled=true;let count=0
  try{
    if(net){
      const user=$('#user').value.trim()
      if(!/^[a-zA-Z0-9_-]{2,30}$/.test(user))throw Error('Revisa el nombre de usuario.')
      error.textContent='Consultando partidas públicas…'
      const r=await fetch('https://lichess.org/api/games/user/'+encodeURIComponent(user)+'?max=10&finished=true&ongoing=false&pgnInJson=true&clocks=false&evals=false&perfType=rapid,classical,blitz,bullet',{headers:{Accept:'application/x-ndjson'},credentials:'omit',signal:AbortSignal.timeout(30000)})
      if(!r.ok)throw Error(r.status===429?'Espera al menos un minuto antes de volver a consultar.':'Lichess no pudo entregar las partidas.')
      const data=await r.text()
      if(!modal.open||!submit.isConnected)return
      for(const line of data.split('\n').filter(Boolean)){
        try{
          const item=JSON.parse(line)
          if(item.variant!=='standard'||!['mate','resign','stalemate','timeout','draw','outoftime','variantEnd'].includes(item.status))continue
          const side=['white','black'].find(c=>item.players[c].user?.id?.toLowerCase()===user.toLowerCase())
          if(!side)continue
          const record=readPGN(item.pgn,side==='white'?'w':'b')
          if(storeGame({...record,id:'li-'+item.id,source:'lichess'}))count++
        }catch{continue}
      }
    }else{
      const record=readPGN($('#pgn').value,$('#side').value)
      if(storeGame({...record,source:'pgn'}))count++
    }
    if(count)save()
    close();library();notice(count?'Partidas añadidas · '+count:'No hay partidas nuevas compatibles.')
  }catch(e){error.textContent=e.message+' '+(net?'También puedes importar un PGN.':'')}
  finally{submit.disabled=false}
}
function restore(data){
  if(data.version!==1||!Array.isArray(data.games)||!Array.isArray(data.custom)||!data.cards||!data.skills||!data.days||!Array.isArray(data.results)||!Number.isInteger(data.level)||data.level<1||data.level>10)throw Error('Perfil no compatible.')
  for(const r of [...data.games,...(data.session?[data.session]:[])]){
    if(!Array.isArray(r.moves)||r.moves.length>600||!['w','b'].includes(r.side)||r.level!==undefined&&(!Number.isInteger(r.level)||r.level<1||r.level>10))throw Error('Registro no válido.')
    replay(r.moves)
  }
  for(const p of data.custom){
    if(!p.custom||typeof p.fen!=='string'||!new Chess().validate_fen(p.fen).valid||!Array.isArray(p.answers)||!play(new Chess(p.fen),p.move)||!p.answers.includes(p.move))throw Error('Ejercicio no válido.')
  }
  for(const [ok,n] of Object.values(data.skills))if(!Number.isInteger(ok)||!Number.isInteger(n)||ok<0||n<ok)throw Error('Estadísticas no válidas.')
  if(!Object.values(data.days).every(n=>Number.isInteger(n)&&n>=0))throw Error('Historial no válido.')
  if(!confirm('¿Reemplazar el perfil local por esta copia?'))return
  const rev=profile.rev
  profile={...data,rev};save();task=null;goto('stats')
}
async function action(cmd){
  const [key,v]=cmd.split(':')
  switch(key){
    case'close':close();break
    case'flip':flip=!flip;board();break
    case'promote':close();submit(v);break
    case'hint':helped=true;hintSquare=task.move.slice(0,2);feedback=assessText(esc(task.hint));train();break
    case'solution':submit(task.move,true);break
    case'next':nextTask();break
    case'start':{
      const side=$('#color').value,level=+$('#level').value,engine=$('#engine').value
      if(profile.level!==level)profile.results=[]
      profile.level=level;profile.session={side,engine,level,moves:[],assisted:false}
      save();goto('play');break
    }
    case'undo':profile.session.moves.splice(-2);profile.session.assisted=true;save();goto('play');break
    case'retry':await respond();break
    case'assist':await evaluate(true);break
    case'resign':popup('<h2>¿Abandonar partida?</h2><p>Si ya moviste, se registrará como derrota.</p><div class="actions">'+btn('Volver','close')+btn('Abandonar','confirm','primary')+'</div>');break
    case'confirm':close();finishIfOver(true);break
    case'play':case'train':case'library':goto(key);break
    case'open':review=profile.games[+v];index=0;goto('review');break
    case'ply':if(!busy){index=+v;assessment='';hintSquare=null;showReview()}break
    case'evaluate':await evaluate();break
    case'scan':await scan();break
    case'stop':epoch++;cancel();busy=false;assessment='';showReview();break
    case'mine':goto('train');task=profile.custom[0];game=new Chess(task.fen);flip=game.turn()==='b';train();break
    case'export':download('partida.pgn',notation(profile.games[+v]),'application/x-chess-pgn');break
    case'backup':download('AjedrezAbierto-perfil.json',JSON.stringify(profile),'application/json');break
    case'restore':$('#jsonfile').click();break
    case'import':case'lichess':formImport(key==='lichess');break
    case'load':case'fetch':await importData(key==='fetch');break
  }
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!profile||!b||b.disabled)return
  try{
    if(b.dataset.page)goto(b.dataset.page)
    if(b.dataset.sq)choose(b.dataset.sq)
    if(b.dataset.do)await action(b.dataset.do)
    if(b.id==='exit'){
      if(failed&&!confirm('Quedan cambios sin guardar. ¿Salir de todas formas?'))return
      cancel();epoch++;await saveQueue;if(failed&&!confirm('¿Cerrar sin guardar los últimos cambios?'))return
      await post('quit');document.body.innerHTML='<main class="stack"><h1>Sesión cerrada</h1><p>Puedes cerrar esta pestaña. Abre el ejecutable para volver a entrenar.</p></main>'
    }
  }catch(e){notice(e.message)}
})
document.addEventListener('change',async e=>{
  const f=e.target.files?.[0];if(!f)return
  try{
    if(e.target.id==='file'){if(f.size>50000)throw Error('PGN demasiado grande.');$('#pgn').value=await f.text()}
    if(e.target.id==='jsonfile'){if(f.size>7500000)throw Error('Copia demasiado grande.');restore(JSON.parse(await f.text()))}
  }catch(err){if(modal.open)$('#error').textContent=err.message;else notice(err.message)}
})
document.addEventListener('keydown',e=>{
  if(page==='review'&&!busy&&!modal.open&&['ArrowLeft','ArrowRight'].includes(e.key)){
    action('ply:'+Math.max(0,Math.min(review.moves.length,index+(e.key==='ArrowLeft'?-1:1))))
  }
})
async function init(){
  const r=await fetch('profile')
  if(!r.ok)throw Error('No se pudo abrir el perfil local.')
  profile={...defaults(),...await r.json()}
  maia=(await (await fetch('engines')).text())==='maia'
  goto('train')
}
init().catch(e=>{root.textContent=e.message})
