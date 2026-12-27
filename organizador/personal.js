import {pickerOptions} from './nube.js?v=1'
import {localDateString,formatLocalTime,formatLocalDateTime,localInputToIso,DELEGATION_STATUS_LABELS,AI_UPDATE_TYPE_LABELS,AI_UPDATE_WA_LABELS} from './orchestrator-store.js?v=16'
import {cover,projectStatus} from './datos.js?v=8'
const cloudLangClass={Python:'python',HTML:'html',JavaScript:'javascript',CSS:'css',TypeScript:'typescript'}
const monthName = (day, options) => {
  const str=new Date(day+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'UTC',...options})
  return str[0].toUpperCase()+str.slice(1)
}
const addDays=(day,n)=> new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)
const openTask=t=>!['cancelled','done'].includes(t.status)
const kind={repo:'Proyecto',due:'Vencimiento',task:'Tarea',done:'Completada',note:'Recuerdo',decision:'Decisión',event:'Agenda',reminder:'Recordatorio'}
const glyphs={repo:'folder-git-2',due:'clock-3',task:'square-check-big',done:'circle-check',note:'brain',event:'calendar',decision:'book-marked',reminder:'bell'}
const categories={fact:'Dato',preference:'Preferencia',personal:'Personal',technical:'Técnica',instruction:'Instrucción',project:'Proyecto'}
const privacyNames={public:'Público',personal:'Personal',private:'Privado',confidential:'Solo yo'}
const SOURCE_LABELS={manual:'Manual',github:'GitHub',task:'Tarea',decision:'Decisión',memory:'Memoria',external_agent:'Agente externo',watch:'Vigilancia',zafiro:'Zafiro'}
export const focusState={day:'',filter:'all',search:'',taskFilter:'open',todayOrigin:'all',delegateFilter:'all',projDay:'',aiuAgent:'all',aiuDate:'',aiuProject:'',aiuGroup:true}
export function moveMonth(value) {
  const [y,m]=focusState.day.split('-').map(Number)
  focusState.day=new Date(Date.UTC(y,m-1+value,1,12)).toISOString().slice(0,10)
}
function entries({state:s,projects}) {
 const tz=s.profile.timezone
 const all=[]
 const push=(type,title,when,id,end=null,info='')=>{
   if (!when || !Number.isFinite(Date.parse(when))) return
   const day=localDateString(when,tz)
   all.push({type,title,when,id,info,day,end:end?localDateString(new Date(Date.parse(end)-1),tz):day})
 }
 const repos=new Map()
 for(const p of s.loaded_from_cloud ? [] : projects) repos.set(p.name, p.pushed_at)
 for(const p of s.catalog||[]) if(!repos.get(p.name)||Date.parse(p.last_github_activity)>=Date.parse(repos.get(p.name)))repos.set(p.name,p.last_github_activity)
 for (const [name,date] of repos) push('repo',name,date,name)
 for (const t of s.tasks) if(t.status!=='cancelled') push(t.status==='done'?'done':t.due_at?'due':'task',t.title,t.completed_at||t.due_at||t.created_at,t.id,null,t.description)
 for (const m of s.memories) push('note',m.title,m.updated_at,m.id,null,m.content)
 for (const d of s.decisions) if(d.status==='active') push('decision',d.title,d.decided_at,d.id,null,d.decision)
 for (const r of s.reminders) if(r.status!=='cancelled') push('reminder',r.title,r.remind_at,r.id)
 for (const e of s.calendar_events) if(e.status!=='cancelled') push('event',e.title,e.start_at,e.id,e.end_at,e.description)
 return all.sort((a,b)=>Date.parse(a.when)-Date.parse(b.when))
}
const wave=()=>{
 let paths=''
 for(let i=0;i<48;i++){
  const p=i/47
  const a=14+p*107,b=138-p*55,c=32+p*52
  const d='M-8 '+(98+p*70)+' C98 '+(175-p*83)+' 133 '+(a-29)+' 227 '+a+' S342 '+(218-p*150)+' 452 '+b+' S557 '+(c-40)+' 664 '+(c+14)
  paths+='<path d="'+d+'" class="'+([9,10,29].includes(i)?'redline':'stream')+'"/>'
 }
 return '<svg aria-hidden="true" class="wave" viewBox="0 0 640 200" preserveAspectRatio="none">'+paths+'</svg>'
}
const waveArt=wave()
function picker(context){
 const {state:s,esc,icon}=context
 const today=localDateString(new Date(),s.profile.timezone)
 const current=focusState.day||today
 focusState.day=current
 const first=current.slice(0,7)+'-01'
 const wd=(new Date(first+'T12:00Z').getUTCDay()+6)%7
 const [year,month]=first.split('-').map(Number)
 const days=new Date(Date.UTC(year,month,0)).getUTCDate()
 const items=entries(context)
 const on=d=>items.filter(e=>e.day<=d && e.end>=d)
 const chosen=on(current)
 const cells=Array.from({length:Math.ceil((wd+days)/7)*7},(_,i)=>{
   const d=addDays(first,i-wd),events=on(d),n=Number(d.slice(-2))
   const inactive=d.slice(0,7)!==current.slice(0,7)
   const tip=events.map(e=>e.title).join(' · ')
   return `<button class="datez ${inactive?'other':''} ${d===today?'todayz':''}" data-z="day" data-id="${d}" aria-pressed="${d===current}" aria-label="${monthName(d,{day:'numeric',month:'long'})}, ${events.length} actividades" title="${esc(tip)}"><b>${n}</b><span class="pins">${events.slice(0,3).map(e=>'<i class="'+e.type+'"></i>').join('')}</span>${events.length?`<span class="date-tip">${esc(events[0].title)}${events.length>1?' +'+(events.length-1):''}</span>`:''}</button>`
 }).join('')
 return `<div class="date-layout">
 <section class="pane calz">
   <header><h2>${monthName(first,{month:'long',year:'numeric'}).replace(' de ',' ')}</h2>
   <div class="calnav"><button data-z="today">Hoy</button><button aria-label="Mes anterior" data-z="prev">${icon('chevron-left')}</button><button aria-label="Mes siguiente" data-z="next">${icon('chevron-right')}</button></div></header>
   <div class="days">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(a=>'<span>'+a+'</span>').join('')}${cells}</div>
   <div class="legend"><span><i class="repo"></i>Proyectos</span><span><i class="task"></i>Tareas</span><span><i class="event"></i>Agenda</span><span><i class="note"></i>Memoria</span></div>
 </section>
 <section class="pane dayz"><header><div><span class="daylabel">${current===today?'Hoy':monthName(current,{weekday:'long'})}</span><h2>${monthName(current,{day:'numeric',month:'long'})}</h2></div><button class="icon" data-z="add-here" title="Añadir actividad" aria-label="Añadir actividad">${icon('plus')}</button></header>
 <div class="daylist">${chosen.length?chosen.map((e,i)=>`<button class="activity" data-z="detail" data-index="${i}"><span class="glyph ${e.type}">${icon(glyphs[e.type])}</span><span><small>${kind[e.type]} · ${e.day<current?'En curso':formatLocalTime(e.when,s.profile.timezone)}</small><strong>${esc(e.title)}</strong></span>${icon('chevron-right')}</button>`).join(''):`<div class="emptyz">${icon('calendar')}<strong>Un día sin actividades</strong><button data-z="add-here">Añadir actividad ${icon('plus')}</button></div>`}</div>
 <footer>${s.loaded_from_cloud?`<button data-orch="new-event" class="linkz">${icon('calendar')} Agendar un bloque</button>`:`<button data-orch="owner-login" class="linkz">${icon('lock')} Abrir mi agenda privada</button>`}</footer>
 </section></div>`
}
export function calendar(ctx){return picker(ctx)}
function taskList({state:s,icon,esc},arr){
 const today=localDateString(new Date(),s.profile.timezone)
 return arr.map(t=>{
  const d=t.due_at?localDateString(t.due_at,s.profile.timezone):''
  const project=s.catalog?.find(p=>p.id===t.project_id)?.name
  return `<div class="ztask ${t.status==='done'?'finished':''}"><button data-z="toggle" data-id="${esc(t.id)}" role="checkbox" aria-checked="${t.status==='done'}" aria-label="Completar ${esc(t.title)}">${t.status==='done'?icon('check'):''}</button><button data-z="edit-task" data-id="${esc(t.id)}"><strong>${esc(t.title)}</strong>${project?`<small>${esc(project)}</small>`:''}</button><span class="${d&&d<today&&openTask(t)?'late':''}">${d?d===today?'Hoy':monthName(d,{day:'numeric',month:'short'}):'Sin fecha'}</span></div>`
 }).join('') || '<p class="noitems">No hay tareas en esta vista.</p>'
}
const lockCard=(icon,title,body)=>`<div class="pane lockcard">${icon('lock')}<h2>${title}</h2><p>${body}</p><button data-orch="owner-login" class="btn primary">Iniciar sesión ${icon('arrow-right')}</button></div>`
function delegationBadgeCls(d){
 if(d.owner_reviewed)return'p-state-done'
 if(d.status==='bloqueada'||d.status==='fallida')return'p-state-error'
 if(d.status==='entregada')return'p-state-review'
 if(d.status==='en_curso')return'p-state-active'
 if(d.status==='cancelada')return'p-state-archived'
 return'p-state-paused'
}
const INTERNAL_CLIENTS=new Set(['whatsapp','panel','sync-actions'])
function canonicalAgentSlug(raw){
 const s=String(raw||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/^owner:/,'').replace(/^ia-/,'').replace(/-[a-f0-9]{6}$/,'').replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48)
 return s==='chatgpt'?'gpt':s
}
function displayAgentName(slug){
 if(!slug)return'Asistente'
 if(slug==='gpt')return'ChatGPT'
 if(slug==='codex')return'Codex'
 return slug.charAt(0).toUpperCase()+slug.slice(1)
}
function renderDelegationsCard({state:s,esc,icon},filterProjectId=null){
 const base=(s.delegated_tasks||[]).filter(d=>!filterProjectId||d.project_id===filterProjectId)
 const f=filterProjectId?'all':(focusState.delegateFilter||'all')
 const slugSet=new Set()
 for(const c of s.connected_clients||[]){
  if(INTERNAL_CLIENTS.has(String(c.client_name)))continue
  const sc=Array.isArray(c.scopes)?c.scopes:[]
  if(sc.includes('delegations.report')||sc.includes('projects.read')||sc.includes('tasks.write')){
   const k=canonicalAgentSlug(c.client_name)
   if(k)slugSet.add(k)
  }
 }
 for(const d of base){
  const k=canonicalAgentSlug(d.agent_slug)
  if(k)slugSet.add(k)
 }
 const list=base.filter(d=>f==='all'||canonicalAgentSlug(d.agent_slug)===f)
 const tz=s.profile.timezone||'America/Lima'
 const agentChips=[['all','Todos'],...[...slugSet].sort().map(k=>[k,displayAgentName(k)])]
 return `<section class="pane delegations-card">
  <header>
    <div><h2>Encargos a agentes</h2><small class="muted">Los agentes conectados reportan aquí sus encargos sin copiar conversaciones.</small></div>
    ${!filterProjectId?`<div class="segz origin-seg">${agentChips.map(([k,l])=>`<button data-z="del-filter" data-id="${esc(k)}" aria-pressed="${f===k}">${esc(l)}</button>`).join('')}</div>`:''}
  </header>
  ${list.length?`<div class="mini-list">${list.slice(0,12).map(d=>{
    const stLabel=d.owner_reviewed?'Revisado por Marco':(DELEGATION_STATUS_LABELS[d.status]||d.status)
    const proj=(s.catalog||[]).find(p=>p.id===d.project_id)?.name
    const when=d.last_event_at||d.updated_at
    return `<div class="mini-item delegation-row">
      <div class="growz">
        <div class="item-top"><span class="p-badge ${delegationBadgeCls(d)}"><i class="dot"></i>${esc(stLabel)}</span><span class="pill-agent">${esc(d.agent_slug)}</span>${proj?`<small>${esc(proj)}</small>`:'<small>Personal</small>'}</div>
        <strong>${esc(d.title)}</strong>
        ${d.progress_summary?`<p class="muted prose">${esc(d.progress_summary)}</p>`:''}
        ${d.blocker_or_decision?`<p class="blocker-note">Bloqueo/decisión: ${esc(d.blocker_or_decision)}</p>`:''}
        <small>Último informe: ${esc(formatLocalDateTime(when,tz))}${d.progress_pct!==null&&d.progress_pct!==undefined?` · ${d.progress_pct}%`:''}${d.next_step?` · Siguiente: ${esc(d.next_step)}`:''} · Cliente: ${esc(d.authenticated_client)}</small>
      </div>
      <div class="delegation-actions">
        ${d.result_url?`<a class="btn" href="${esc(d.result_url)}" target="_blank" rel="noopener noreferrer">Resultado ${icon('arrow-up-right')}</a>`:''}
        <button class="btn" data-orch="delegate-timeline" data-id="${esc(d.id)}">Cronología</button>
        ${d.status==='entregada'&&!d.owner_reviewed?`<button class="btn primary" data-orch="delegate-review" data-id="${esc(d.id)}" data-reviewed="1">Marcar revisado</button>`:''}
      </div>
    </div>`
  }).join('')}</div>`:`<p class="noitems">${s.loaded_from_cloud?(f!=='all'?`Sin encargos reportados aún por ${esc(displayAgentName(f))}.`:'Aún no hay encargos reportados por agentes externos. Conecta una IA desde Conexiones con el enlace MCP.'):'Inicia sesión para ver tus encargos a agentes.'}</p>`}
 </section>`
}
function renderTodayUnified({state:s,esc,icon},today){
 const tz=s.profile.timezone||'America/Lima'
 const origin=focusState.todayOrigin||'all'
 const rows=[]
 for(const e of s.calendar_events||[]){
   if(e.status==='cancelled')continue
   const sd=localDateString(e.start_at,tz),ed=localDateString(new Date(Date.parse(e.end_at)-1),tz)
   if(sd<=today&&ed>=today)rows.push({origin:'agenda',temporal:'previsto',title:e.title,when:e.start_at,detail:e.all_day?'Todo el día':formatLocalTime(e.start_at,tz)})
 }
 for(const t of s.tasks||[]){
   if(t.status==='cancelled'||t.status==='done'||!t.due_at)continue
   if(localDateString(t.due_at,tz)===today)rows.push({origin:'tareas',temporal:'vence',title:t.title,when:t.due_at,detail:t.project_id?((s.catalog||[]).find(p=>p.id===t.project_id)?.name||'Proyecto'):'Personal'})
 }
 for(const r of s.daily_activity||[]){
   if(r.activity_date!==today)continue
   const o=r.source_type==='external_agent'?'encargos':r.source_type==='watch'?'vigilancias':(r.source_type==='github'||r.source_type==='manual'||r.source_type==='zafiro')?'proyectos':'tareas'
   rows.push({origin:o,temporal:'realizado',title:r.title,when:r.occurred_at,detail:[r.actor,r.evidence_status==='proposed'?'propuesta':''].filter(Boolean).join(' · ')})
 }
 for(const w of s.web_watch_results||[]){
   if(localDateString(w.first_seen_at,tz)===today&&w.change_kind!=='baseline'){
     rows.push({origin:'vigilancias',temporal:'realizado',title:w.title,when:w.first_seen_at,detail:w.entity||w.deadline_text||'Hallazgo nuevo',url:w.direct_url})
   }
 }
 const filtered=rows.filter(r=>origin==='all'||r.origin===origin).sort((a,b)=>Date.parse(a.when)-Date.parse(b.when))
 const filters=[['all','Todo'],['agenda','Agenda'],['tareas','Tareas'],['proyectos','Proyectos'],['encargos','Encargos'],['vigilancias','Vigilancias']]
 const tBadge={previsto:['Previsto','p-state-paused'],vence:['Vence','p-state-review'],realizado:['Realizado','p-state-done']}
 return `<section class="pane today-unified">
  <header>
    <div><h2>¿Qué tengo y qué hice hoy?</h2><small class="muted">${esc(today)} · ${esc(tz)}${s.activity_reliable_from?` · Bitácora fiable desde ${esc(s.activity_reliable_from)}`:''}</small></div>
    <div class="segz origin-seg">${filters.map(([k,l])=>`<button data-z="today-origin" data-id="${k}" aria-pressed="${origin===k}">${l}</button>`).join('')}</div>
  </header>
  ${filtered.length?`<div class="mini-list">${filtered.slice(0,18).map(r=>{
    const [lbl,cls]=tBadge[r.temporal]||['Registro','p-state-unknown']
    return `<div class="mini-item"><div class="growz"><div class="item-top"><span class="p-badge ${cls}"><i class="dot"></i>${lbl}</span><small>${esc(r.origin)} · ${esc(formatLocalTime(r.when,tz))}</small></div><strong>${esc(r.title)}</strong>${r.detail?`<small>${esc(r.detail)}</small>`:''}</div>${r.url?`<a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Abrir ${icon('arrow-up-right')}</a>`:''}</div>`
  }).join('')}</div>`:`<p class="noitems">Sin registros para este filtro hoy en Zafiro.</p>`}
 </section>`
}
function safeHttpHref(raw){
 try{
  if(typeof raw!=='string'||!raw.trim())return''
  const u=new URL(raw.trim())
  if(u.protocol!=='https:'&&u.protocol!=='http:')return''
  if(u.username||u.password)return''
  return u.toString()
 }catch{return''}
}
function aiuAttribution(u){
 const origin=canonicalAgentSlug(u.authenticated_client)
 const name=canonicalAgentSlug(u.agent_slug)
 if(u.source_kind==='owner_manual')return 'Anotado por Marco · sobre '+displayAgentName(name)
 const dot=id=>['dot','dots','chatgpt-dot','chatgpt-dots','dot-de-chatgpt','dots-de-chatgpt'].includes(id)
 const byDot=dot(origin)||(origin==='gpt'&&(dot(name)||dot(canonicalAgentSlug(u.declared_agent_name))))
 const sender=byDot?'Dot de ChatGPT':origin==='gpt'?'ChatGPT':displayAgentName(origin)
 return 'Recibido de '+sender
}
function summarizeAiUpdatesUi(rows){
 const newConvThreads=new Set()
 let itemized=0,agg=0,replies=0,decisions=0,manual=0
 const replyThreads=new Set()
 for(const r of rows){
  if(r.needs_decision)decisions+=1
  if(r.source_kind==='owner_manual')manual+=1
  if(r.update_type==='new_conversation'){
   if(r.is_aggregate_count)agg+=Number(r.reported_count||1)
   else{
    const k=r.thread_ref?`${r.agent_slug}:${r.thread_ref}`:`item:${r.id}`
    if(!newConvThreads.has(k)){newConvThreads.add(k);itemized+=1}
   }
  }else if(r.update_type==='thread_reply'){
   replies+=r.is_aggregate_count?Number(r.reported_count||1):1
   replyThreads.add(r.thread_ref?`${r.agent_slug}:${r.thread_ref}`:`item:${r.id}`)
  }
 }
 return{itemized,agg,replies,replyThreads:replyThreads.size,decisions,manual}
}
function renderAiUpdatesInbox({state:s,esc,icon}){
 const tz=s.profile.timezone||'America/Lima'
 const all=s.ai_updates||[]
 const slugSet=new Set()
 for(const c of s.connected_clients||[]){
  if(INTERNAL_CLIENTS.has(String(c.client_name)))continue
  const k=canonicalAgentSlug(c.client_name)
  if(k)slugSet.add(k)
 }
 for(const u of all){
  const k=canonicalAgentSlug(u.agent_slug)
  if(k)slugSet.add(k)
 }
 for(const p of s.ai_update_source_prefs||[]){
  const k=canonicalAgentSlug(p.agent_slug)
  if(k)slugSet.add(k)
 }
 const fAgent=focusState.aiuAgent||'all'
 const fDate=focusState.aiuDate||''
 const fProj=focusState.aiuProject||''
 const grouped=focusState.aiuGroup!==false
 const filtered=all.filter(u=>{
  if(fAgent!=='all'&&canonicalAgentSlug(u.agent_slug)!==fAgent)return false
  if(fProj&&u.project_id!==fProj)return false
  if(fDate&&localDateString(new Date(u.occurred_at||u.received_at),tz)!==fDate)return false
  return true
 })
 const stats=summarizeAiUpdatesUi(filtered)
 const projById=new Map((s.catalog||[]).map(p=>[p.id,p.name]))
 const delById=new Map((s.delegated_tasks||[]).map(d=>[d.id,d.title]))
 const displayRows=[]
 if(grouped){
  const seenThreads=new Map()
  for(const u of filtered){
   if(u.update_type==='thread_reply'&&u.thread_ref){
    const k=`${u.agent_slug}:${u.thread_ref}`
    if(seenThreads.has(k)){seenThreads.get(k).replies.push(u);continue}
    const g={...u,replies:[u]}
    seenThreads.set(k,g)
    displayRows.push(g)
   }else displayRows.push({...u,replies:[]})
  }
 }else{
  for(const u of filtered)displayRows.push({...u,replies:[]})
 }
 return `<section class="pane ai-inbox-card" id="novedades-ia">
  <header>
    <div>
      <h2>Novedades de mis IA</h2>
      <small class="muted">Las novedades de tus IA llegan automáticamente a tu WhatsApp. Las notas que registras tú se quedan aquí.</small>
    </div>
    <div class="segz origin-seg">
      <button data-z="aiu-agent" data-id="all" aria-pressed="${fAgent==='all'}">Todas</button>
      ${[...slugSet].sort().map(sl=>`<button data-z="aiu-agent" data-id="${esc(sl)}" aria-pressed="${fAgent===sl}">${esc(displayAgentName(sl))}</button>`).join('')}
    </div>
  </header>
  <div class="aiu-filters">
    <label>Fecha<input type="date" id="aiu-date-filter" value="${esc(fDate)}" aria-label="Filtrar novedades por fecha"></label>
    <label>Proyecto<select id="aiu-project-filter" aria-label="Filtrar novedades por proyecto"><option value="">Todos</option>${(s.catalog||[]).map(p=>`<option value="${esc(p.id)}" ${fProj===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="aiu-check"><input type="checkbox" id="aiu-group-toggle" ${grouped?'checked':''}>Agrupar hilos</label>
    ${fDate?`<button type="button" class="btn" data-z="aiu-clear-date">Todas las fechas</button>`:`<button type="button" class="btn" data-z="aiu-today">Solo hoy</button>`}
  </div>
  <div class="aiu-kpis">
    <span><b>${stats.itemized}</b> conversación(es)</span>
    <span><b>${stats.agg}</b> sin título</span>
    <span><b>${stats.replies}</b> resp. en <b>${stats.replyThreads}</b> hilo(s)</span>
    <span><b>${stats.decisions}</b> decisión(es)</span>
    ${stats.manual?`<span><b>${stats.manual}</b> anotada(s) por Marco</span>`:''}
  </div>
  ${displayRows.length?`<div class="mini-list">${displayRows.slice(0,18).map(u=>{
    const href=safeHttpHref(u.conversation_url)
    const isGroupedReplies=u.replies&&u.replies.length>1
    const tLabel=isGroupedReplies?`${u.replies.length} respuestas en hilo`:(u.is_aggregate_count&&u.reported_count?`${AI_UPDATE_TYPE_LABELS[u.update_type]||u.update_type} (${u.reported_count} sin título)`:(AI_UPDATE_TYPE_LABELS[u.update_type]||u.update_type))
    const waState=u.outbox_status&&['pending','processing','sent','delivered','failed','cancelled'].includes(u.outbox_status)&&u.whatsapp_status!=='skipped_muted'&&u.whatsapp_status!=='skipped_privacy'&&u.whatsapp_status!=='skipped_owner_source'?u.outbox_status:u.whatsapp_status
    const waLabel=u.outbox_delivery_uncertain?'Envío incierto (sin reenviar)':(AI_UPDATE_WA_LABELS[waState]||waState)
    const projName=u.project_id?projById.get(u.project_id):''
    const delName=u.delegation_id?delById.get(u.delegation_id):''
    const headline=u.title||(u.is_aggregate_count&&u.reported_count?`${u.reported_count} conversación(es) nueva(s) sin títulos compartidos`:tLabel)
    return `<article class="mini-item aiu-card ${u.owner_read_at?'aiu-read':'aiu-unread'}">
      <div class="growz">
        <div class="item-top">
          <span class="p-badge ${u.needs_decision?'p-state-error':u.owner_read_at?'p-state-done':'p-state-review'}"><i class="dot"></i>${esc(u.needs_decision?'Decisión pendiente':tLabel)}</span>
          <span class="pill-agent">${esc(aiuAttribution(u))}</span>
          ${projName?`<small>${esc(projName)}</small>`:''}
          ${delName?`<small>Encargo: ${esc(delName)}</small>`:''}
        </div>
        <strong>${esc(headline)}</strong>
        ${u.summary?`<p class="muted prose">${esc(u.summary)}</p>`:''}
        ${isGroupedReplies?`<small>Hilo: ${esc(u.thread_ref)} · ${u.replies.length} mensajes recibidos</small>`:''}
        <div class="aiu-status-row">
          <small>Recibido: ${esc(formatLocalDateTime(u.received_at,tz))}</small>
          <small>Panel: ${u.owner_read_at?'Leído en Zafiro':'Sin leer'}</small>
          <small>${esc(waLabel)}${waState==='failed'&&!u.outbox_delivery_uncertain?' · Puedes reintentar el aviso':''}</small>
        </div>
      </div>
      <div class="delegation-actions">
        ${href?`<a class="btn" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Abrir conversación ${icon('arrow-up-right')}</a>`:''}
        ${!u.owner_read_at?`<button type="button" class="btn" data-orch="aiu-read" data-id="${esc(u.id)}">Marcar leído</button>`:''}
        ${(waState==='failed'||u.whatsapp_status==='failed')&&u.source_kind!=='owner_manual'?`<button type="button" class="btn" data-orch="aiu-retry-wa" data-id="${esc(u.id)}">Reintentar aviso</button>`:''}
        ${u.linked_task_id?`<span class="p-badge p-state-active"><i class="dot"></i>Tarea creada</span>`:`<button type="button" class="btn" data-orch="aiu-create-task" data-id="${esc(u.id)}">Crear tarea</button>`}
      </div>
    </article>`
  }).join('')}</div>`:`<p class="noitems">No he recibido novedades con este filtro. Recuerda que Zafiro solo muestra lo que los agentes autorizados o tú le comuniquen.</p>`}
 </section>`
}
export function home(ctx){
 const {state:s,esc,icon}=ctx
 const now=new Date(),tz=s.profile.timezone,day=localDateString(now,tz)
 const h=Number(new Intl.DateTimeFormat('es-PE',{timeZone:tz,hour:'2-digit',hourCycle:'h23'}).format(now))
 const greet=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches'
 const name=s.profile.full_name?.split(' ')[0]||'Marco'
 const open=s.tasks.filter(openTask)
 const latest=entries(ctx).reverse().filter(e=>e.when && Date.parse(e.when)<=now && (e.type==='repo'||e.type==='note'||e.type==='done'||e.type==='decision')).slice(0,4)
 return `<section class="welcome">${waveArt}
   <div class="folio"><i></i>${monthName(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
   <h1>${greet}, ${esc(name)}<em>.</em></h1>
   <p>${s.loaded_from_cloud?(open.length===1?'Tienes una tarea pendiente':open.length?'Tienes '+open.length+' tareas pendientes':'Estás al día con tus tareas')+' y '+s.memories.length+' '+(s.memories.length===1?'recuerdo guardado.':'recuerdos guardados.'):'Tu agenda, tus proyectos y tu memoria en un solo lugar.'}</p>
   <div class="quickz"><button data-z="new-task" class="btn primary">${icon('plus')} Nueva tarea</button><button data-orch="new-memory" class="btn">${icon('brain')} Guardar recuerdo</button><button data-orch="log-progress" class="btn">${icon('activity')} Registrar avance</button></div>
 </section>
 ${s.loaded_from_cloud?renderAiUpdatesInbox(ctx):''}
 ${s.loaded_from_cloud?renderTodayUnified(ctx,day):''}
 ${s.loaded_from_cloud?renderDelegationsCard(ctx):''}
 ${picker(ctx)}
 <div class="underz"><section class="pane"><header><h2>Mis tareas</h2><button class="linkz" data-orch="go" data-target="todo">Ver todas ${icon('arrow-right')}</button></header>
 ${s.loaded_from_cloud?taskList(ctx,open.slice(0,4)):`<button class="tinylock" data-orch="owner-login">${icon('lock')} Inicia sesión para ver tus tareas personales.</button>`}
 </section><section class="pane"><header><h2>Actividad reciente</h2>${icon('activity')}</header>
 ${latest.map(e=>`<button class="recentz" data-z="reveal" data-id="${e.day}">${icon(glyphs[e.type])}<span>${esc(e.title)}</span><small>${monthName(e.day,{day:'numeric',month:'short'})}</small></button>`).join('')||'<p class="noitems">Sin actividad registrada.</p>'}</section></div>`
}
function projectPicker(ctx, current, label) {
 return `<label class="cloud-select">${ctx.icon('folders')}<select id="project-scope" aria-label="${label}">${pickerOptions(ctx.state.catalog, current, ctx.esc, 'Todos los proyectos', true)}</select></label>`
}
const matchesScope = (id, scope) => !scope || (scope==='personal' ? !id : id===scope)

export function personalTasks(ctx){
 const {state:s,icon}=ctx
 if(!s.loaded_from_cloud)return lockCard(icon,'Tus tareas personales','Consulta lo pendiente y guarda fechas que también puedan ver tus asistentes.')
 const filter=focusState.taskFilter, project=focusState.taskProject||''
 const arr=s.tasks.filter(t=>matchesScope(t.project_id,project)&&t.status!=='cancelled'&&(filter==='all'||(filter==='open'?openTask(t):t.status==='done')))
 return `<div class="rowz"><div class="segz">${[['open','Pendientes'],['done','Completadas'],['all','Todas']].map(([k,l])=>`<button data-z="task-filter" data-id="${k}" aria-pressed="${filter===k}">${l}</button>`).join('')}</div>${projectPicker(ctx,project,'Filtrar tareas por proyecto')}<button class="btn primary" data-z="new-task" data-project="${ctx.esc(project)}">${icon('plus')} Nueva tarea</button></div>
 <section class="pane">${taskList(ctx,arr)}</section>`
}

const fields=[['areas_of_interest','Intereses'],['technical_skills','Conocimientos'],['habitual_tools','Herramientas'],['goals','Objetivos']]
export function identity({state:s,icon,esc}){
 if(!s.loaded_from_cloud)return lockCard(icon,'Un perfil para tus asistentes','Abre tu espacio para revisar qué saben de ti tus asistentes autorizados y actualizar tus objetivos y preferencias.')
 const p=s.profile
 return `<section class="pane who"><header><img src="../avatar.webp" alt=""><div><h2>${esc(p.full_name)}</h2><span>${esc(p.timezone)} · @${esc(p.github_username)}</span></div><button class="btn" data-z="edit-profile">${icon('pencil')} Editar perfil</button></header>
 <p>${esc(p.bio||'Añade una breve presentación.')}</p></section>
 <div class="zfields">${fields.map(([key,name])=>`<div class="pane"><h2>${name}</h2><div class="chips">${(p[key]||[]).map(v=>`<span>${esc(v)}</span>`).join('')||'Sin especificar'}</div></div>`).join('')}</div>
 <div class="pane"><h2>Cómo trabajo</h2><p class="zbody">${esc(p.working_style||'Sin especificar')}</p></div>
 <div class="pane"><h2>Mi memoria por MCP</h2><p class="zbody">Las IA que autorices con el enlace MCP universal pueden consultar tu perfil y catálogo según los permisos que apruebes. Marca un recuerdo como «Solo yo» para reservarlo al panel.</p><button class="linkz lower" data-action="mcp">Acceso de IA ${icon('arrow-right')}</button></div>`
}
export function remember(ctx){
 const {state:s,icon,esc}=ctx
 const scope=focusState.noteProject||''
 if(!s.loaded_from_cloud)return lockCard(icon,'Lo que quieres recordar','Accede a tus recuerdos, decisiones y conversaciones compartidas por MCP.')
 const records=[...s.memories.filter(m=>matchesScope(m.project_id,scope)).map(m=>({...m,type:'Recuerdo',stamp:m.updated_at})),...s.decisions.filter(d=>!scope && d.status==='active').map(d=>({...d,type:'Decisión',stamp:d.decided_at,content:[d.decision,d.justification].filter(Boolean).join(' · ')})),...s.summaries.filter(()=>!scope).map(v=>({title:v.topic,type:'Conversación',stamp:v.occurred_at,content:[v.problem_attempted,v.implemented_solution,v.next_recommended_action].filter(Boolean).join(' · ')}))].sort((a,b)=>Date.parse(b.stamp)-Date.parse(a.stamp))
 return `<div class="rowz"><label class="zfind">${icon('search')}<input type="search" id="find-recall" placeholder="Buscar en mi memoria" aria-label="Buscar en mi memoria"></label>${projectPicker(ctx,scope,'Filtrar notas por proyecto')}<div><button class="btn" data-orch="new-decision">${icon('book-marked')} Registrar decisión</button><button class="btn primary" data-orch="new-memory" data-project="${esc(scope)}">${icon('plus')} Nueva nota</button></div></div>
 <div class="zfields" id="recalls">${records.map(r=>`<article class="pane recall">
 <header><small>${esc(categories[r.category]||r.type)} · ${monthName(localDateString(r.stamp,s.profile.timezone),{day:'numeric',month:'short',year:'numeric'})}</small>${r.type==='Recuerdo'?`<button class="icon" data-z="edit-memory" data-id="${esc(r.id)}" aria-label="Editar recuerdo">${icon('pencil')}</button><button class="icon" data-orch="del-memory" data-id="${esc(r.id)}" aria-label="Archivar recuerdo">${icon('archive')}</button>`:''}</header>
 <h2>${esc(r.title)}</h2><p class="zbody">${esc(r.content)}</p><small>${esc([s.catalog.find(p=>p.id===r.project_id)?.name,privacyNames[r.privacy],r.agent].filter(Boolean).join(' · '))}</small>
 </article>`).join('')}</div><div id="no-recall" class="noitems" ${records.length?'hidden':''}>No hay recuerdos que mostrar.</div>`
}
export function wirePersonal({context,render,compact,closeDialog,mutateCloud,announce,errorInDialog,switchSection,refreshCloud}){
 const askLogin=()=>document.querySelector('#account').click()
 const active=()=>context().state.loaded_from_cloud
 const showForm=(title,id,body)=>{compact(title,`<form class="settings-form" id="${id}">${body}<button class="btn primary" type="submit">Guardar</button></form>`)}
 const find=(list,id)=>list.find(r=>r.id===id)
 document.addEventListener('change',ev=>{
  if(ev.target.id!=='project-scope')return
  const tasks=document.body.dataset.section==='todo'
  focusState[tasks?'taskProject':'noteProject']=ev.target.value
  render()
  document.querySelector('#project-scope')?.focus({preventScroll:true})
 })
 document.addEventListener('input',ev=>{
  if(ev.target.id!=='find-recall')return
  const norm=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  let count=0
  for(const row of document.querySelectorAll('.recall')){
    row.hidden=!norm(row.textContent).includes(norm(ev.target.value.trim()))
    if(!row.hidden)count++
  }
  document.querySelector('#no-recall').hidden=!!count
 })
 document.addEventListener('click',async ev=>{
  const target=ev.target.closest('[data-z]')
  if(!target)return
  const {z,id,index}=target.dataset
  const ctx=context(),{state:s,icon,esc}=ctx,tz=s.profile.timezone
  const today=localDateString(new Date(),tz)
  const redraw=()=>{render();document.querySelector('.datez[aria-pressed=true]')?.focus({preventScroll:true})}
  if(z==='today'||z==='day'){focusState.day=id||today;redraw();if(z==='day'&&matchMedia('(max-width:730px)').matches)document.querySelector('.dayz')?.scrollIntoView({block:'nearest'});return}
  if(z==='prev'||z==='next'){moveMonth(z==='next'?1:-1);return redraw()}
  if(z==='reveal'){focusState.day=id;switchSection('agenda');document.querySelector('[data-mode=monthly]')?.click();return}
  if(z==='project-tasks'||z==='project-notes'){
   const tasks=z==='project-tasks'
   if(document.querySelector('#dialog')?.open)closeDialog()
   focusState[tasks?'taskProject':'noteProject']=target.dataset.project||''
   if(tasks)focusState.taskFilter='open'
   switchSection(tasks?'todo':'memory')
   return
  }
  if(z==='task-filter'){focusState.taskFilter=id;return render()}
  if(z==='today-origin'){focusState.todayOrigin=id;return render()}
  if(z==='del-filter'){focusState.delegateFilter=id;return render()}
  if(z==='aiu-agent'){focusState.aiuAgent=id;return render()}
  if(z==='aiu-today'){focusState.aiuDate=today;return render()}
  if(z==='aiu-clear-date'){focusState.aiuDate='';return render()}
  if(z==='proj-day-today'){focusState.projDay=today;return render()}
  if(z==='detail'){
   const e=entries(ctx).filter(e=>e.day<=focusState.day&&e.end>=focusState.day)[Number(index)]
   if(!e)return
   const repo=e.type==='repo'
   const task=['due','done','task'].includes(e.type)
   const evInfo=s.calendar_events.find(c=>c.id===e.id)
   compact(esc(kind[e.type]),`<div class="zdetail"><h3>${esc(e.title)}</h3><p>${repo?'Última actividad registrada · ':''}${monthName(e.day,{day:'numeric',month:'long',year:'numeric'})} · ${formatLocalTime(e.when,tz)}${evInfo?' – '+formatLocalTime(evInfo.end_at,tz):''}</p><p class="zbody">${esc(e.info||'')}</p>
   ${repo?`<a class="btn primary" target="_blank" rel="noopener noreferrer" href="https://github.com/ilusionist21/${encodeURIComponent(e.title)}">Abrir en GitHub ${icon('arrow-up-right')}</a>`:task||e.type==='note'?`<button class="btn" data-z="${task?'edit-task':'edit-memory'}" data-id="${esc(e.id)}">Editar</button>`:''}</div>`)
   return
  }
  if(!active())return askLogin()
  if(z==='add-here')return compact('Añadir actividad',`<div class="zchoice"><button class="btn" data-z="new-task" data-date="${focusState.day}">${icon('square-check-big')} Tarea con fecha</button><button class="btn" data-orch="new-event">${icon('calendar')} Bloque de agenda</button><button class="btn" data-orch="new-reminder">${icon('bell')} Recordatorio</button></div>`)
  if(z==='toggle'){
    const task=find(s.tasks,id)
    if(!task)return
    target.disabled=true
    const result=await mutateCloud('/tasks',{method:'PATCH',body:{id,status:task.status==='done'?'todo':'done'},summary:'Actualizar tarea',successMsg:task.status==='done'?'Tarea reabierta.':'Tarea completada.'})
    if(!result.ok)target.disabled=false
  }
  if(z==='new-task'||z==='edit-task'){
    const task=find(s.tasks,id)
    const due=task?.due_at?localDateString(task.due_at,tz)+'T'+new Intl.DateTimeFormat('en-GB',{timeZone:tz,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date(task.due_at)):target.dataset.date?target.dataset.date+'T09:00':''
    showForm(task?'Editar tarea':'Nueva tarea','personal-task',`<input name="id" type="hidden" value="${esc(task?.id||'')}"><label>Tarea<input name="title" maxlength="240" required placeholder="¿Qué tienes pendiente?" value="${esc(task?.title||'')}" autofocus></label>
    ${task?.description?`<p class="zbody">${esc(task.description)}</p>`:''}<label>Fecha límite · ${esc(tz)}<input type="datetime-local" name="due" value="${esc(due)}"></label>
    ${task?`<label>Estado<select name="status">${Object.entries({todo:'Pendiente',in_progress:'En curso',done:'Completada',blocked:'Bloqueada',cancelled:'Cancelada'}).map(([k,v])=>`<option value="${k}" ${task.status===k?'selected':''}>${v}</option>`).join('')}</select></label>`:`<label>Proyecto<select name="project"><option value="">Personal</option>${s.catalog.map(p=>`<option value="${esc(p.id)}" ${target.dataset.project===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`}`)
  }
  if(z==='edit-profile'){
   const p=s.profile
   showForm('Editar mi perfil','personal-who',`<label>Nombre<input required maxlength="120" name="full_name" value="${esc(p.full_name)}"></label>
   <label>Quién soy<textarea name="bio" maxlength="1800" rows="4">${esc(p.bio||'')}</textarea></label>
   <label>Cómo trabajo<textarea name="working_style" rows="3">${esc(p.working_style||'')}</textarea></label>
   ${fields.map(([k,l])=>`<label>${l} · uno por línea<textarea name="${k}" rows="3">${esc((p[k]||[]).join('\n'))}</textarea></label>`).join('')}`)
  }
  if(z==='edit-memory'){
   const m=find(s.memories,id)
   if(!m)return
   const options=(obj,val)=>Object.entries(obj).map(([k,v])=>`<option value="${k}" ${val===k?'selected':''}>${v}</option>`).join('')
   showForm('Editar recuerdo','personal-note',`<input type="hidden" name="id" value="${esc(id)}"><label>Título<input name="title" required maxlength="160" value="${esc(m.title)}"></label><label>Contenido<textarea name="content" required rows="5" maxlength="3000">${esc(m.content)}</textarea></label>
   <label>Categoría<select name="category">${options(categories,m.category)}</select></label><label>Privacidad<select name="privacy_level">${options(privacyNames,m.privacy)}</select></label>`)
  }
 })
 document.addEventListener('submit', async ev=>{
   const form=ev.target
   const formId=form.getAttribute('id')||''
   if(!formId.startsWith('personal-'))return
   ev.preventDefault()
   const data=Object.fromEntries(new FormData(form))
   const who=formId==='personal-who', note=formId==='personal-note'
   if(who) for(const [key] of fields)data[key]=data[key].split('\n').map(v=>v.trim()).filter(Boolean)
   else if(!note){
     data.due_at=data.due?localInputToIso(data.due,context().state.profile.timezone):null
     if(!data.id)data.project_id=data.project||null
     else if(find(context().state.tasks,data.id)?.status===data.status)delete data.status
     delete data.due;delete data.project
   }
   if(note&&data.content.length>3000)return errorInDialog('Esta nota antigua supera los 3000 caracteres. Acórtala antes de guardar o conserva el original sin cambios.')
   if(data.title!==undefined&&!data.title.trim())return errorInDialog('Escribe un título.')
   const btn=form.querySelector('[type=submit]');btn.disabled=true
   const result=await mutateCloud(who?'/profile':note?'/memories':'/tasks',{method:who||data.id?'PATCH':'POST',body:data,summary:who?'Editar perfil':note?'Editar recuerdo':'Guardar tarea',successMsg:'Guardado en tu memoria.'})
   if(form.isConnected&&(result.ok||result.persisted))closeDialog()
   else if(form.isConnected){btn.disabled=false;errorInDialog(result.error)}
 })
}

export function cloudProjects({state:s,icon,esc}){
 if(!s.loaded_from_cloud)return lockCard(icon,'Mi catálogo de proyectos','Inicia sesión para ver las fichas de la nube.')
 const tz=s.profile.timezone||'America/Lima'
 const today=localDateString(new Date(),tz)
 const pickedDay=focusState.projDay||today
 focusState.projDay=pickedDay
 const list=s.catalog||[]
 const dayLog=(s.daily_activity||[]).filter(r=>r.scope==='project'&&r.activity_date===pickedDay)
 const projById=new Map(list.map(p=>[p.id,p]))
 return `<section class="pane proj-today">
   <header>
     <div>
       <h2>Mi trabajo de hoy (${esc(pickedDay)})</h2>
       <small class="muted">${s.activity_reliable_from?`Bitácora diaria fiable desde ${esc(s.activity_reliable_from)}. Un día sin registro no significa falta de trabajo.`:'Aún no hay bitácora diaria registrada.'}</small>
     </div>
     <div class="quick-row">
       <input type="date" id="proj-day-picker" aria-label="Fecha de bitácora" value="${esc(pickedDay)}">
       <button class="btn" data-z="proj-day-today">Hoy</button>
       <button class="btn primary" data-orch="log-progress">${icon('plus')} Registrar avance</button>
     </div>
   </header>
   ${dayLog.length?`<div class="mini-list">${dayLog.map(r=>{
     const p=projById.get(r.project_id)
     return `<div class="mini-item"><div class="growz"><div class="item-top"><span class="p-badge ${r.evidence_status==='proposed'?'p-state-review':'p-state-done'}"><i class="dot"></i>${r.evidence_status==='proposed'?'Propuesta':'Confirmado'}</span><small>${esc(SOURCE_LABELS[r.source_type]||r.source_type)} · ${esc(r.actor)} · ${esc(formatLocalTime(r.occurred_at,tz))}</small></div><strong>${esc(r.title)}</strong>${r.summary?`<p class="muted prose">${esc(r.summary)}</p>`:''}${p?`<small>Proyecto: ${esc(p.name)}</small>`:''}</div></div>`
   }).join('')}</div>`:`<p class="noitems">Sin avances registrados el ${esc(pickedDay)}. Usa «Registrar avance» para anotar diseño, reuniones o investigación sin commit.</p>`}
 </section>
 <div class="rowz"><label class="zfind">${icon('search')}<input id="find-recall" type="search" aria-label="Buscar un proyecto" placeholder="Buscar un proyecto"></label>
 <button class="btn" data-z="project-tasks">${icon('square-check-big')} Ver tareas</button></div>
 <div class="zfields">${list.map(p=>{
   const st=projectStatus(p.status,p.archived===true)
   const langCls=cloudLangClass[p.primary_language]||''
   const langLabel=p.primary_language||'Proyecto'
   const openTasks=(s.tasks||[]).filter(t=>t.project_id===p.id&&openTask(t))
   const noteCount=s.memories.filter(m=>m.project_id===p.id).length
   const pToday=dayLog.filter(r=>r.project_id===p.id)
   const pLast=(s.daily_activity||[]).find(r=>r.project_id===p.id)
   const pDels=(s.delegated_tasks||[]).filter(d=>d.project_id===p.id&&d.status!=='cancelada')
   const nextStep=(Array.isArray(p.next_steps)&&p.next_steps[0])||(openTasks[0]?.title)||''
   return `<article class="pane recall cloud-card">
   <div class="cover cloud-cover"><img src="recursos/paisaje-${cover(p)}.webp" alt="" loading="lazy"><span class="private cloud-vis">${icon(p.visibility==='private'?'lock':'globe')}${p.visibility==='private'?'Privado':'Público'}</span><a class="icon cover-link" href="https://github.com/ilusionist21/${encodeURIComponent(p.name)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${esc(p.name)} en GitHub">${icon('arrow-up-right')}</a></div>
   <div class="cloud-body">
     <div class="cloud-meta"><span class="p-badge p-state-${st.key}"><i class="dot"></i>${esc(st.label)}</span><span class="language ${langCls}"><i class="dot"></i>${esc(langLabel)}</span></div>
     <h2>${esc(p.name)}</h2>
     <p class="zbody">${esc(p.short_description||'Sin descripción')}</p>
     <div class="cloud-details">
       <small><b>Hoy:</b> ${pToday.length?esc(pToday.length+' registro(s)'):'Sin registro'}</small>
       <small><b>Último avance:</b> ${pLast?esc(formatLocalDateTime(pLast.occurred_at,tz)):(p.last_github_activity?esc(formatLocalDateTime(p.last_github_activity,tz)):'Sin datos')}</small>
       <small><button class="linkz" data-z="project-tasks" data-project="${esc(p.id)}">${openTasks.length} ${openTasks.length===1?'pendiente':'pendientes'}</button> · <button class="linkz" data-z="project-notes" data-project="${esc(p.id)}">${noteCount} ${noteCount===1?'nota':'notas'}</button>${pDels.length?` · <b>Agentes:</b> ${pDels.length}`:''}</small>
       ${nextStep?`<small><b>Siguiente paso:</b> ${esc(nextStep)}</small>`:''}
     </div>
     <div class="quick-row lower">
       <button class="linkz" data-z="new-task" data-project="${esc(p.id)}">${icon('plus')} Tarea</button>
       <button class="linkz" data-orch="new-memory" data-project="${esc(p.id)}">${icon('sticky-note')} Nota</button>
       <button class="linkz" data-orch="log-progress" data-project="${esc(p.id)}">${icon('activity')} Avance</button>
     </div>
   </div>
   </article>`
 }).join('')}</div>
 <p id="no-recall" hidden>No hay proyectos que coincidan.</p>`
}
