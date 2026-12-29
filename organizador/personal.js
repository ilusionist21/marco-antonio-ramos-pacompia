import {pickerOptions} from './nube.js?v=1'
import {localDateString,formatLocalTime,formatLocalDateTime,localInputToIso,DELEGATION_STATUS_LABELS,AI_UPDATE_TYPE_LABELS,AI_UPDATE_WA_LABELS} from './orchestrator-store.js?v=22'
import {
  addDaysIso,
  buildLookupBundle,
  buildPersonalAgendaEntries,
  entriesOnDay,
  extractTaskDateOnly,
  filterAgendaEntries,
  findAgendaEntry,
  hasProjectRelation,
  isPersonalNote,
  isPersonalReminder,
  isPersonalTask,
  isProfileMemory,
} from './personal-filter.js?v=5'
import {cover,projectStatus} from './datos.js?v=8'

const cloudLangClass={Python:'python',HTML:'html',JavaScript:'javascript',CSS:'css',TypeScript:'typescript'}
const monthName = (day, options) => {
  const str=new Date(day+'T12:00:00Z').toLocaleDateString('es-PE',{timeZone:'UTC',...options})
  return str[0].toUpperCase()+str.slice(1)
}
const addDays=(day,n)=> new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)
const openTask=t=>!['cancelled','done'].includes(t.status)
const kind={due:'Vencimiento',task:'Tarea',done:'Completada',event:'Cita',reminder:'Recordatorio'}
const glyphs={due:'clock-3',task:'square-check-big',done:'circle-check',event:'calendar',reminder:'bell'}
const categories={fact:'Dato',preference:'Preferencia',personal:'Personal',technical:'Técnica',instruction:'Instrucción',project:'Proyecto'}
const profileCategories={preference:'Preferencia',instruction:'Instrucción',fact:'Dato personal'}
const privacyNames={public:'Público',personal:'Personal',private:'Privado',confidential:'Solo yo'}
const REMINDER_STATUS_META={
  pending:{label:'Pendiente',cls:'p-state-review'},
  processing:{label:'Enviando',cls:'p-state-active'},
  sent:{label:'Enviado',cls:'p-state-done'},
  delivered:{label:'Entregado',cls:'p-state-done'},
  failed:{label:'Error',cls:'p-state-error'},
  cancelled:{label:'Cancelado',cls:'p-state-archived'},
  dismissed:{label:'Descartado',cls:'p-state-archived'},
  snoozed:{label:'Pospuesto',cls:'p-state-paused'},
}
const SOURCE_LABELS={manual:'Manual',github:'GitHub',task:'Tarea',decision:'Decisión',memory:'Memoria',external_agent:'Agente externo',watch:'Vigilancia',zafiro:'Zafiro'}
export const focusState={day:'',agendaSearch:'',filter:'all',search:'',taskFilter:'open',taskProject:'',noteProject:'',reminderFilter:'active',delegateFilter:'all',projDay:'',aiuAgent:'all',aiuDate:'',aiuProject:'',aiuGroup:true}

export const OPEN_DETAIL_KEY = 'marco:organizador:proyectos:v1:open-detail:v1'
export function moveMonth(value) {
  const [y,m]=focusState.day.split('-').map(Number)
  focusState.day=new Date(Date.UTC(y,m-1+value,1,12)).toISOString().slice(0,10)
}

function toLocalInput(iso, tz) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return ''
  return localDateString(iso, tz) + 'T' + new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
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
 const tz=s.profile.timezone||'America/Lima'
 const today=localDateString(new Date(),tz)
 const current=focusState.day||today
 focusState.day=current
 const first=current.slice(0,7)+'-01'
 const wd=(new Date(first+'T12:00Z').getUTCDay()+6)%7
 const [year,month]=first.split('-').map(Number)
 const days=new Date(Date.UTC(year,month,0)).getUTCDate()
 const allPersonal=buildPersonalAgendaEntries(s,tz)
 const items=filterAgendaEntries(allPersonal,focusState.agendaSearch)
 const on=d=>entriesOnDay(items,d)
 const chosen=on(current)
 const cells=Array.from({length:Math.ceil((wd+days)/7)*7},(_,i)=>{
   const d=addDays(first,i-wd),events=on(d),n=Number(d.slice(-2))
   const inactive=d.slice(0,7)!==current.slice(0,7)
   const tip=events.map(e=>e.title).join(' · ')
   return `<button class="datez ${inactive?'other':''} ${d===today?'todayz':''}" data-z="day" data-id="${d}" aria-pressed="${d===current}" aria-label="${monthName(d,{day:'numeric',month:'long'})}, ${events.length} ${events.length===1?'actividad':'actividades'}" title="${esc(tip)}"><b>${n}</b><span class="pins">${events.slice(0,3).map(e=>'<i class="'+e.type+'"></i>').join('')}</span>${events.length?`<span class="date-tip">${esc(events[0].title)}${events.length>1?' +'+(events.length-1):''}</span>`:''}</button>`
 }).join('')
 const emptyTitle=focusState.agendaSearch.trim()?'Sin coincidencias en tu agenda':'Un día libre'
 return `<div class="date-layout">
 <section class="pane calz">
   <header><h2>${monthName(first,{month:'long',year:'numeric'}).replace(' de ',' ')}</h2>
   <div class="calnav"><button data-z="today">Hoy</button><button aria-label="Mes anterior" data-z="prev">${icon('chevron-left')}</button><button aria-label="Mes siguiente" data-z="next">${icon('chevron-right')}</button></div></header>
   <label class="zfind agenda-search">${icon('search')}<input type="search" id="agenda-search" value="${esc(focusState.agendaSearch)}" placeholder="Buscar en mi agenda personal…" aria-label="Buscar en mi agenda personal"></label>
   <div class="days">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(a=>'<span>'+a+'</span>').join('')}${cells}</div>
   <div class="legend"><span><i class="event"></i>Citas</span><span><i class="due"></i>Vencimientos</span><span><i class="reminder"></i>Recordatorios</span></div>
 </section>
 <section class="pane dayz"><header><div><span class="daylabel">${current===today?'Hoy':monthName(current,{weekday:'long'})}</span><h2>${monthName(current,{day:'numeric',month:'long'})}</h2></div><button class="icon" data-z="add-here" title="Añadir a este día" aria-label="Añadir a este día">${icon('plus')}</button></header>
 <div class="daylist">${chosen.length?chosen.map(e=>{
   const timeTxt=e.dateOnly?'Sin hora':e.allDay?'Todo el día':e.day<current?'En curso':formatLocalTime(e.when,tz)
   const editAct=e.type==='event'?'edit-event':e.type==='reminder'?'edit-reminder':'edit-task'
   return `<div class="agenda-item-row"><button class="activity" data-z="detail" data-entry-type="${esc(e.type)}" data-entry-id="${esc(e.id)}"><span class="glyph ${e.type}">${icon(glyphs[e.type])}</span><span><small><span class="agenda-time">${esc(timeTxt)}</span> · ${esc(kind[e.type])}</small><strong>${esc(e.title)}</strong></span>${icon('chevron-right')}</button>${s.loaded_from_cloud?`<button type="button" class="icon agenda-row-edit" data-z="${editAct}" data-id="${esc(e.id)}" aria-label="Editar ${esc(e.title)}" title="Editar">${icon('pencil')}</button>`:''}</div>`
 }).join(''):`<div class="emptyz">${icon('calendar')}<strong>${emptyTitle}</strong><button data-z="add-here">Añadir cita o tarea ${icon('plus')}</button></div>`}</div>
 <footer>${s.loaded_from_cloud?`<button data-z="add-here" class="linkz">${icon('plus')} Añadir cita, tarea o recordatorio</button>`:`<button data-orch="owner-login" class="linkz">${icon('lock')} Abrir mi agenda privada</button>`}</footer>
 </section></div>`
}
export function calendar(ctx){return picker(ctx)}

function taskList({state:s,icon,esc},arr,showProject=false){
 const tz=s.profile.timezone||'America/Lima'
 const today=localDateString(new Date(),tz)
 return arr.map(t=>{
  const d=t.due_at?localDateString(t.due_at,tz):(extractTaskDateOnly(t)||'')
  const isDateOnly=!t.due_at&&Boolean(d)
  const project=showProject?s.catalog?.find(p=>p.id===t.project_id)?.name:''
  return `<div class="ztask ${t.status==='done'?'finished':''}"><button data-z="toggle" data-id="${esc(t.id)}" role="checkbox" aria-checked="${t.status==='done'}" aria-label="${t.status==='done'?'Reabrir':'Completar'} ${esc(t.title)}">${t.status==='done'?icon('check'):''}</button><button class="ztask-main" data-z="edit-task" data-id="${esc(t.id)}"><strong>${esc(t.title)}</strong>${project?`<small>${esc(project)}</small>`:t.description?`<small>${esc(t.description)}</small>`:''}</button><span class="${d&&d<today&&openTask(t)?'late':''}">${d?(d===today?'Hoy':monthName(d,{day:'numeric',month:'short'}))+(isDateOnly?' · sin hora':''):'Sin fecha'}</span><div class="ztask-actions"><button type="button" class="icon" data-z="edit-task" data-id="${esc(t.id)}" aria-label="Editar ${esc(t.title)}" title="Editar">${icon('pencil')}</button><button type="button" class="icon" data-z="del-task" data-id="${esc(t.id)}" aria-label="Retirar ${esc(t.title)}" title="Retirar tarea">${icon('trash-2')}</button></div></div>`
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
  ${list.length?`<div class="mini-list">${list.slice(0,18).map(d=>{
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
  ${displayRows.length?`<div class="mini-list">${displayRows.slice(0,24).map(u=>{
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

export function aiUpdatesView(ctx){
 if(!ctx.state.loaded_from_cloud)return lockCard(ctx.icon,'Novedades de tus IA','Inicia sesión para consultar novedades y encargos reportados por tus asistentes.')
 return `<section class="orch-stack">${renderAiUpdatesInbox(ctx)}${renderDelegationsCard(ctx)}</section>`
}

export function home(ctx){
 const {state:s,esc,icon}=ctx
 const now=new Date(),tz=s.profile.timezone||'America/Lima',day=localDateString(now,tz)
 const h=Number(new Intl.DateTimeFormat('es-PE',{timeZone:tz,hour:'2-digit',hourCycle:'h23'}).format(now))
 const greet=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches'
 const name=s.profile.full_name?.split(' ')[0]||'Marco'
 const lookups=buildLookupBundle(s)
 const personalOpen=(s.tasks||[]).filter(t=>isPersonalTask(t,lookups)&&openTask(t))
 const personalEntries=buildPersonalAgendaEntries(s,tz)
 const todayEntries=entriesOnDay(personalEntries,day)
 const activeReminders=(s.reminders||[]).filter(r=>isPersonalReminder(r,lookups)&&['pending','processing','failed'].includes(r.status)).slice(0,4)
 const unreadUpdates=(s.ai_updates||[]).filter(u=>!u.owner_read_at).length
 const activeDelegations=(s.delegated_tasks||[]).filter(d=>!['cancelada','entregada'].includes(d.status)||!d.owner_reviewed).length
 return `<section class="welcome">${waveArt}
   <div class="folio"><i></i>${monthName(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
   <h1>${greet}, ${esc(name)}<em>.</em></h1>
   <p>${s.loaded_from_cloud?(todayEntries.length===1?'Tienes un compromiso personal hoy':todayEntries.length?'Tienes '+todayEntries.length+' compromisos personales hoy':'Tu agenda personal de hoy está libre')+' · '+(personalOpen.length===1?'1 tarea personal pendiente':personalOpen.length+' tareas personales pendientes')+'.':'Tu espacio personal, agenda y notas en un solo lugar.'}</p>
   <div class="quickz">
     <button data-z="new-event" class="btn primary">${icon('calendar')} Nueva cita</button>
     <button data-z="new-task" class="btn">${icon('plus')} Nueva tarea</button>
     <button data-z="new-reminder" class="btn">${icon('bell')} Recordatorio</button>
     <button data-z="new-memory" class="btn">${icon('sticky-note')} Nueva nota</button>
   </div>
 </section>
 ${s.loaded_from_cloud?`
 <div class="underz">
   <section class="pane">
     <header><h2>Hoy en mi agenda</h2><button class="linkz" data-orch="go" data-target="agenda">Ver mes ${icon('arrow-right')}</button></header>
     ${todayEntries.length?`<div class="daylist compact-daylist">${todayEntries.map(e=>`<button class="activity" data-z="detail" data-entry-type="${esc(e.type)}" data-entry-id="${esc(e.id)}"><span class="glyph ${e.type}">${icon(glyphs[e.type])}</span><span><small><span class="agenda-time">${esc(e.allDay?'Todo el día':e.day<day?'En curso':formatLocalTime(e.when,tz))}</span> · ${esc(kind[e.type])}</small><strong>${esc(e.title)}</strong></span>${icon('chevron-right')}</button>`).join('')}</div>`:`<p class="noitems">Tu agenda personal de hoy está despejada.</p>`}
   </section>
   <section class="pane">
     <header><h2>Recordatorios próximos</h2><button class="linkz" data-orch="go" data-target="reminders">Ver todos ${icon('arrow-right')}</button></header>
     ${activeReminders.length?`<div class="mini-list">${activeReminders.map(r=>{
       const st=REMINDER_STATUS_META[r.status]||{label:r.status,cls:'p-state-unknown'}
       return `<div class="mini-item"><div class="growz"><div class="item-top"><span class="p-badge ${st.cls}"><i class="dot"></i>${esc(st.label)}</span><small>${esc(formatLocalDateTime(r.remind_at,tz))}</small></div><strong>${esc(r.title)}</strong></div><button type="button" class="icon" data-z="edit-reminder" data-id="${esc(r.id)}" aria-label="Editar ${esc(r.title)}">${icon('pencil')}</button></div>`
     }).join('')}</div>`:`<p class="noitems">Sin recordatorios pendientes.</p>`}
   </section>
 </div>
 <section class="pane lower">
   <header><h2>Mis tareas personales</h2><button class="linkz" data-orch="go" data-target="todo">Ver todas ${icon('arrow-right')}</button></header>
   ${taskList(ctx,personalOpen.slice(0,5),false)}
 </section>
 <div class="home-discrete-links">
   <button type="button" class="link-pill" data-orch="go" data-target="ai-updates">${icon('bell')}<span>Novedades de mis IA${unreadUpdates?` · ${unreadUpdates} sin leer`:''}${activeDelegations?` · ${activeDelegations} encargos`:''}</span>${icon('arrow-right')}</button>
   <button type="button" class="link-pill" data-orch="go" data-target="library">${icon('folders')}<span>Espacio de proyectos</span>${icon('arrow-right')}</button>
 </div>
 `:`<section class="pane lockcard">${icon('lock')}<h2>Tu espacio personal privado</h2><p>Inicia sesión para consultar tus citas, tareas, notas y recordatorios personales.</p><button data-orch="owner-login" class="btn primary">Iniciar sesión ${icon('arrow-right')}</button></section>`}`
}

export function personalTasks(ctx){
 const {state:s,icon,esc}=ctx
 if(!s.loaded_from_cloud)return lockCard(icon,'Tus tareas personales','Consulta lo pendiente y guarda fechas que también puedan ver tus asistentes.')
 const filter=focusState.taskFilter, project=focusState.taskProject||''
 const lookups=buildLookupBundle(s)
 const projObj=project&&project!=='personal'?(s.catalog||[]).find(p=>p.id===project):null
 const scoped=Boolean(projObj)
 const arr=(s.tasks||[]).filter(t=>{
   if(t.status==='cancelled')return false
   if(scoped){if(t.project_id!==projObj.id)return false}
   else if(!isPersonalTask(t,lookups))return false
   return filter==='all'||(filter==='open'?openTask(t):t.status==='done')
 })
 return `${scoped?`<div class="scope-banner">${icon('folders')}<span>Tareas del proyecto <strong>${esc(projObj.name)}</strong></span><button type="button" class="btn" data-z="clear-task-scope">Volver a personales</button></div>`:''}
 <div class="rowz"><div class="segz">${[['open','Pendientes'],['done','Completadas'],['all','Todas']].map(([k,l])=>`<button data-z="task-filter" data-id="${k}" aria-pressed="${filter===k}">${l}</button>`).join('')}</div>
 <button class="btn primary" data-z="new-task" data-project="${scoped?esc(projObj.id):''}">${icon('plus')} ${scoped?'Nueva tarea del proyecto':'Nueva tarea'}</button></div>
 <section class="pane">${taskList(ctx,arr,scoped)}</section>`
}

const fields=[['areas_of_interest','Intereses'],['technical_skills','Conocimientos'],['habitual_tools','Herramientas'],['goals','Objetivos']]
export function identity({state:s,icon,esc}){
 if(!s.loaded_from_cloud)return lockCard(icon,'Un perfil para tus asistentes','Abre tu espacio para revisar qué saben de ti tus asistentes autorizados y actualizar tus objetivos y preferencias.')
 const p=s.profile
 const tz=p.timezone||'America/Lima'
 const profMems=(s.memories||[]).filter(isProfileMemory)
 return `<section class="pane who"><header><img src="../avatar.webp" alt=""><div><h2>${esc(p.full_name)}</h2><span>${esc(tz)} · @${esc(p.github_username)}</span></div><button class="btn" data-z="edit-profile">${icon('pencil')} Editar perfil</button></header>
 <p>${esc(p.bio||'Añade una breve presentación.')}</p></section>
 <div class="zfields">${fields.map(([key,name])=>`<div class="pane"><h2>${name}</h2><div class="chips">${(p[key]||[]).map(v=>`<span>${esc(v)}</span>`).join('')||'Sin especificar'}</div></div>`).join('')}</div>
 <div class="pane"><h2>Cómo trabajo</h2><p class="zbody">${esc(p.working_style||'Sin especificar')}</p></div>
 <section class="pane who-memories">
   <header><div><h2>Memoria personal y preferencias</h2><small class="muted">Preferencias, instrucciones y datos sobre ti. Separado de tus notas libres y de la agenda.</small></div><button class="btn" data-z="new-profile-mem">${icon('plus')} Añadir dato o preferencia</button></header>
   ${profMems.length?`<div class="zfields">${profMems.map(m=>`<article class="pane recall recall-inline"><header><small>${esc(profileCategories[m.category]||categories[m.category]||'Personal')} · ${esc(privacyNames[m.privacy]||'Personal')}</small><button class="icon" data-z="edit-memory" data-id="${esc(m.id)}" aria-label="Editar ${esc(m.title)}">${icon('pencil')}</button><button class="icon" data-orch="del-memory" data-id="${esc(m.id)}" aria-label="Retirar ${esc(m.title)}">${icon('trash-2')}</button></header><h3>${esc(m.title)}</h3><p class="zbody">${esc(m.content)}</p></article>`).join('')}</div>`:`<p class="noitems">Sin preferencias o datos adicionales registrados todavía.</p>`}
 </section>
 <div class="pane"><h2>Notas libres y MCP</h2><p class="zbody">Las notas que gestionas día a día viven en <strong>Notas</strong>. Los asistentes autorizados consultan tu perfil según los permisos que apruebes; marca un dato como «Solo yo» para reservarlo al panel.</p><div class="quick-row lower"><button class="linkz" data-orch="go" data-target="memory">${icon('sticky-note')} Ir a mis notas ${icon('arrow-right')}</button><button class="linkz" data-action="mcp">Acceso de IA ${icon('arrow-right')}</button></div></div>`
}

export function remember(ctx){
 const {state:s,icon,esc}=ctx
 const scope=focusState.noteProject||''
 if(!s.loaded_from_cloud)return lockCard(icon,'Tus notas personales','Accede a tus notas privadas y organízalas sin mezclarlas con la agenda ni con tus repositorios.')
 const tz=s.profile.timezone||'America/Lima'
 const projObj=scope&&scope!=='personal'?(s.catalog||[]).find(p=>p.id===scope):null
 const scoped=Boolean(projObj)
 const records=scoped
   ? [
       ...(s.memories||[]).filter(m=>m.project_id===projObj.id&&m.is_active!==false).map(m=>({...m,type:'Nota',stamp:m.updated_at})),
       ...(s.decisions||[]).filter(d=>d.project_id===projObj.id&&d.status==='active').map(d=>({...d,type:'Decisión',stamp:d.decided_at,content:[d.decision,d.justification].filter(Boolean).join(' · ')})),
     ].sort((a,b)=>Date.parse(b.stamp)-Date.parse(a.stamp))
   : (s.memories||[]).filter(isPersonalNote).map(m=>({...m,type:'Nota',stamp:m.updated_at})).sort((a,b)=>Date.parse(b.stamp)-Date.parse(a.stamp))

 return `${scoped?`<div class="scope-banner">${icon('folders')}<span>Notas y decisiones de <strong>${esc(projObj.name)}</strong></span><button type="button" class="btn" data-z="clear-note-scope">Volver a notas personales</button></div>`:''}
 <div class="rowz"><label class="zfind">${icon('search')}<input type="search" id="find-recall" placeholder="${scoped?'Buscar en este proyecto…':'Buscar en mis notas…'}" aria-label="Buscar notas"></label><div>${scoped?`<button class="btn" data-orch="new-decision" data-project="${esc(projObj.id)}">${icon('book-marked')} Registrar decisión</button>`:''}<button class="btn primary" data-z="new-memory" data-project="${scoped?esc(projObj.id):''}">${icon('plus')} ${scoped?'Nota del proyecto':'Nueva nota'}</button></div></div>
 <div class="zfields" id="recalls">${records.map(r=>`<article class="pane recall">
 <header><small>${esc(r.type==='Decisión'?'Decisión técnica':(categories[r.category]||r.type))} · ${monthName(localDateString(r.stamp,tz),{day:'numeric',month:'short',year:'numeric'})}</small>${r.type==='Nota'?`<button class="icon" data-z="edit-memory" data-id="${esc(r.id)}" aria-label="Editar ${esc(r.title)}">${icon('pencil')}</button><button class="icon" data-orch="del-memory" data-id="${esc(r.id)}" aria-label="Retirar ${esc(r.title)}">${icon('trash-2')}</button>`:''}</header>
 <h2>${esc(r.title)}</h2><p class="zbody">${esc(r.content)}</p><small>${esc([privacyNames[r.privacy],scoped&&r.type==='Nota'?projObj.name:''].filter(Boolean).join(' · '))}</small>
 </article>`).join('')}</div><div id="no-recall" class="noitems" ${records.length?'hidden':''}>${scoped?'No hay notas ni decisiones registradas para este proyecto.':'No hay notas personales todavía. Crear una nota no la agrega a tu Agenda.'}</div>
 ${!scoped?`<p class="muted lower"><button type="button" class="linkz" data-orch="go" data-target="who">${icon('person')} Preferencias, instrucciones y datos de perfil están en Yo ${icon('arrow-right')}</button></p>`:''}`
}

export function remindersView(ctx){
 const {state:s,icon,esc}=ctx
 if(!s.loaded_from_cloud)return lockCard(icon,'Tus recordatorios','Inicia sesión para programar, editar y cancelar tus avisos personales.')
 const tz=s.profile.timezone||'America/Lima'
 const lookups=buildLookupBundle(s)
 const filter=focusState.reminderFilter||'active'
 const allPersonal=(s.reminders||[]).filter(r=>!hasProjectRelation(r,lookups))
 const list=allPersonal.filter(r=>{
   if(filter==='all')return true
   if(filter==='history')return ['sent','delivered','cancelled','dismissed'].includes(r.status)
   return ['pending','processing','failed','snoozed'].includes(r.status)
 }).sort((a,b)=>Date.parse(a.remind_at)-Date.parse(b.remind_at))

 return `<div class="rowz"><div class="segz">${[['active','Activos'],['history','Historial'],['all','Todos']].map(([k,l])=>`<button data-z="rem-filter" data-id="${k}" aria-pressed="${filter===k}">${l}</button>`).join('')}</div>
 <button class="btn primary" data-z="new-reminder">${icon('plus')} Nuevo recordatorio</button></div>
 <section class="pane">
   ${list.length?`<div class="mini-list">${list.map(r=>{
     const st=REMINDER_STATUS_META[r.status]||{label:r.status,cls:'p-state-unknown'}
     const locked=Boolean(r.send_started_at)||['sent','delivered'].includes(r.status)
     const canCancel=!locked&&r.status!=='cancelled'&&r.status!=='dismissed'
     const chLabel=r.channel==='whatsapp'?'WhatsApp':'Panel'
     return `<article class="mini-item reminder-row">
       <div class="growz">
         <div class="item-top"><span class="p-badge ${st.cls}"><i class="dot"></i>${esc(st.label)}</span><small>${esc(formatLocalDateTime(r.remind_at,tz))} (${esc(tz)}) · ${esc(chLabel)} · ${esc(privacyNames[r.privacy_level]||'Personal')}</small></div>
         <strong>${esc(r.title)}</strong>
         ${r.message&&r.message!==r.title?`<p class="muted prose">${esc(r.message)}</p>`:''}
         ${r.last_error?`<small class="slot-err">${esc(r.last_error)}</small>`:''}
       </div>
       <div class="reminder-actions">
         ${!locked?`<button type="button" class="btn" data-z="edit-reminder" data-id="${esc(r.id)}">${icon('pencil')} Editar</button>`:''}
         ${canCancel?`<button type="button" class="btn" data-z="cancel-reminder" data-id="${esc(r.id)}">Cancelar</button>`:''}
         ${!locked?`<button type="button" class="icon" data-z="del-reminder" data-id="${esc(r.id)}" aria-label="Eliminar ${esc(r.title)}" title="Eliminar">${icon('trash-2')}</button>`:''}
       </div>
     </article>`
   }).join('')}</div>`:`<p class="noitems">${filter==='active'?'No tienes recordatorios personales activos.':'No hay recordatorios en esta vista.'}</p>`}
 </section>`
}

export function openProjectDetailById(projectId, ctx, compact, announce) {
  const { state: s, icon, esc } = ctx
  if (!s.loaded_from_cloud) return false
  const p = (s.catalog || []).find(item => String(item.id) === String(projectId))
  if (!p) {
    if (typeof announce === 'function') announce('Ese proyecto ya no está disponible.', 'info')
    return false
  }
  const tz = s.profile.timezone || 'America/Lima'
  const st = projectStatus(p.status, p.archived === true)
  const openTasks = (s.tasks || []).filter(t => t.project_id === p.id && openTask(t))
  const notesCount = (s.memories || []).filter(m => m.project_id === p.id && m.is_active !== false).length
  const lastAct = p.last_github_activity ? formatLocalDateTime(p.last_github_activity, tz) : 'Sin actividad registrada'
  const visLabel = p.visibility === 'private' ? 'Privado' : 'Público'
  compact(esc(p.name), `<div class="zdetail">
    <div class="project-detail-meta">
      <span class="p-badge p-state-${st.key}"><i class="dot"></i>${esc(st.label)}</span>
      <span>${esc(visLabel)}</span>
      ${p.primary_language ? `<span>${esc(p.primary_language)}</span>` : ''}
      <span>Actividad: ${esc(lastAct)}</span>
    </div>
    <p class="zbody">${esc(p.short_description || 'Sin descripción registrada.')}</p>
    <div class="quick-row lower">
      <button class="btn" data-z="project-tasks" data-project="${esc(p.id)}">${icon('square-check-big')} Tareas (${openTasks.length})</button>
      <button class="btn" data-z="project-notes" data-project="${esc(p.id)}">${icon('sticky-note')} Notas (${notesCount})</button>
      <button class="btn" data-z="new-task" data-project="${esc(p.id)}">${icon('plus')} Nueva tarea</button>
      <a class="btn" href="https://github.com/ilusionist21/${encodeURIComponent(p.name)}" target="_blank" rel="noopener noreferrer">GitHub ${icon('arrow-up-right')}</a>
    </div>
  </div>`)
  return true
}

const VALID_SECTIONS = new Set(['dashboard','who','agenda','todo','memory','reminders','library','ai-updates','connections','ai-center','notifications','automations','settings'])
const VALID_AGENDA_MODES = new Set(['daily','weekly','monthly'])
const VALID_TASK_FILTERS = new Set(['open','done','all'])
const VALID_DETAIL_TYPES = new Set(['event','due','task','reminder','project'])
const VALID_ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const VALID_ID = /^[A-Za-z0-9_-]{1,80}$/

function isRealIsoDay(d) {
  if (!VALID_ISO_DAY.test(String(d || ''))) return false
  const parsed = Date.parse(`${d}T12:00:00Z`)
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === d
}

export function applyOpenTarget(payload, ctx, { compact, announce, switchSection, setAgendaMode }) {
  if (!payload || typeof payload !== 'object') return false
  const { state: s } = ctx
  if (!s.loaded_from_cloud) return false
  const sec = VALID_SECTIONS.has(payload.section) ? payload.section : null
  const mode = VALID_AGENDA_MODES.has(payload.agendaMode) ? payload.agendaMode : null
  const day = isRealIsoDay(payload.day) ? payload.day : null
  const taskFilter = VALID_TASK_FILTERS.has(payload.taskFilter) ? payload.taskFilter : null
  const type = VALID_DETAIL_TYPES.has(payload.type) ? payload.type : null
  const id = VALID_ID.test(String(payload.id || '')) ? String(payload.id) : null

  if (mode && typeof setAgendaMode === 'function') setAgendaMode(mode)
  if (day) focusState.day = day
  if (taskFilter) {
    focusState.taskFilter = taskFilter
    focusState.taskProject = ''
  }
  if (sec && typeof switchSection === 'function') {
    switchSection(sec)
  } else if (type === 'project' && typeof switchSection === 'function') {
    switchSection('library')
  }
  if (type === 'project' && id) {
    return openProjectDetailById(id, ctx, compact, announce)
  }
  if (type && id) {
    return openPersonalDetailByRef(type, id, ctx, compact, announce)
  }
  return Boolean(sec || mode || day || taskFilter)
}

export function openPersonalDetailByRef(type, id, ctx, compact, announce) {
  const { state: s, icon, esc } = ctx
  if (!s.loaded_from_cloud) return false
  if (type === 'project') return openProjectDetailById(id, ctx, compact, announce)
  const tz = s.profile.timezone || 'America/Lima'
  const lookups = buildLookupBundle(s)
  const normType = type === 'task' ? 'due' : type
  if (normType === 'event' || normType === 'due' || normType === 'reminder') {
    const agendaEntry = findAgendaEntry(buildPersonalAgendaEntries(s, tz), normType, id)
    if (agendaEntry) {
      const evRaw = agendaEntry.type === 'event' ? (s.calendar_events || []).find(r => String(r.id) === String(agendaEntry.id)) : null
      const remRaw = agendaEntry.type === 'reminder' ? (s.reminders || []).find(r => String(r.id) === String(agendaEntry.id)) : null
      const taskRaw = agendaEntry.type === 'due' ? (s.tasks || []).find(r => String(r.id) === String(agendaEntry.id)) : null
      const timeInfo = agendaEntry.dateOnly ? 'Sin hora' : agendaEntry.allDay ? 'Todo el día' : `${formatLocalTime(agendaEntry.when, tz)}${evRaw ? ' – ' + formatLocalTime(evRaw.end_at, tz) : ''}`
      let actions = ''
      if (agendaEntry.type === 'event' && evRaw) {
        actions = `<button class="btn primary" data-z="edit-event" data-id="${esc(evRaw.id)}">${icon('pencil')} Editar o reprogramar</button><button class="btn" data-z="cancel-event" data-id="${esc(evRaw.id)}">Cancelar cita</button>`
      } else if (agendaEntry.type === 'reminder' && remRaw) {
        const locked = Boolean(remRaw.send_started_at) || ['sent', 'delivered'].includes(remRaw.status)
        actions = !locked ? `<button class="btn primary" data-z="edit-reminder" data-id="${esc(remRaw.id)}">${icon('pencil')} Editar o reprogramar</button><button class="btn" data-z="cancel-reminder" data-id="${esc(remRaw.id)}">Cancelar recordatorio</button>` : ''
      } else if (agendaEntry.type === 'due' && taskRaw) {
        actions = `<button class="btn primary" data-z="toggle" data-id="${esc(taskRaw.id)}">${icon('check')} ${taskRaw.status === 'done' ? 'Reabrir' : 'Completar'}</button><button class="btn" data-z="edit-task" data-id="${esc(taskRaw.id)}">${icon('pencil')} Editar</button><button class="btn" data-z="del-task" data-id="${esc(taskRaw.id)}">Retirar</button>`
      }
      compact(esc(kind[agendaEntry.type] || 'Detalle'), `<div class="zdetail"><h3>${esc(agendaEntry.title)}</h3><p>${monthName(agendaEntry.day, { day: 'numeric', month: 'long', year: 'numeric' })} · ${esc(timeInfo)} (${esc(tz)})</p>${agendaEntry.info ? `<p class="zbody">${esc(agendaEntry.info)}</p>` : ''}<div class="quick-row lower">${actions}</div></div>`)
      return true
    }
    if (normType === 'due') {
      const taskRaw = (s.tasks || []).find(t => String(t.id) === String(id) && isPersonalTask(t, lookups))
      if (taskRaw) {
        const dOnly = !taskRaw.due_at ? extractTaskDateOnly(taskRaw) : null
        const dueTxt = taskRaw.due_at ? formatLocalDateTime(taskRaw.due_at, tz) : dOnly ? `${monthName(dOnly, { day: 'numeric', month: 'long', year: 'numeric' })} · sin hora` : 'Sin fecha'
        compact('Tarea', `<div class="zdetail"><h3>${esc(taskRaw.title)}</h3><p>${esc(dueTxt)}</p>${taskRaw.description ? `<p class="zbody">${esc(taskRaw.description)}</p>` : ''}<div class="quick-row lower"><button class="btn primary" data-z="toggle" data-id="${esc(taskRaw.id)}">${icon('check')} ${taskRaw.status === 'done' ? 'Reabrir' : 'Completar'}</button><button class="btn" data-z="edit-task" data-id="${esc(taskRaw.id)}">${icon('pencil')} Editar</button><button class="btn" data-z="del-task" data-id="${esc(taskRaw.id)}">Retirar</button></div></div>`)
        return true
      }
    }
  }
  if (typeof announce === 'function') announce('Ese elemento ya no está disponible en tu agenda.', 'info')
  return false
}

export function wirePersonal({context,render,compact,closeDialog,mutateCloud,announce,errorInDialog,switchSection,setAgendaMode,confirmAction}){
 const askLogin=()=>document.querySelector('#account').click()
 const active=()=>context().state.loaded_from_cloud
 const showForm=(title,id,body)=>{compact(title,`<form class="settings-form" id="${id}">${body}<button class="btn primary" type="submit">Guardar</button></form>`)}
 const find=(list,id)=>(list||[]).find(r=>String(r.id)===String(id))
 const inFlight=new Set()

 window.ZafiroOpenTarget = (payload) => {
   if (!payload || typeof payload !== 'object') return
   const ctx = context()
   if (!ctx.state.loaded_from_cloud) {
     try { sessionStorage.setItem(OPEN_DETAIL_KEY, JSON.stringify(payload)) } catch {}
     return
   }
   try { sessionStorage.removeItem(OPEN_DETAIL_KEY) } catch {}
   applyOpenTarget(payload, ctx, { compact, announce, switchSection, setAgendaMode })
 }

 window.ZafiroOpenDetail = (type, id) => {
   if (!type || !id) return
   window.ZafiroOpenTarget({ type: String(type), id: String(id) })
 }

 const confirmHelper=async(opts)=>{
   if(typeof confirmAction==='function')return confirmAction(opts)
   return window.confirm(opts.title)
 }

 document.addEventListener('change',ev=>{
  if(ev.target.id==='rem-privacy'||ev.target.id==='rem-channel'){
    const form=ev.target.closest('#personal-reminder')
    if(!form)return
    const priv=form.querySelector('#rem-privacy')
    const ch=form.querySelector('#rem-channel')
    const hint=form.querySelector('#rem-privacy-hint')
    if(priv&&ch){
      const isConf=priv.value==='confidential'
      const waOpt=ch.querySelector('option[value="whatsapp"]')
      if(waOpt)waOpt.disabled=isConf
      if(isConf&&ch.value==='whatsapp')ch.value='panel'
      if(hint)hint.hidden=!isConf
    }
  }
 })

 document.addEventListener('input',ev=>{
  if(ev.target.id==='find-recall'){
    const norm=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    let count=0
    for(const row of document.querySelectorAll('.recall')){
      row.hidden=!norm(row.textContent).includes(norm(ev.target.value.trim()))
      if(!row.hidden)count++
    }
    const empty=document.querySelector('#no-recall')
    if(empty)empty.hidden=!!count
    return
  }
  if(ev.target.id==='agenda-search'){
    focusState.agendaSearch=ev.target.value
    const pos=ev.target.selectionStart
    render()
    const box=document.querySelector('#agenda-search')
    if(box){box.focus({preventScroll:true});try{box.setSelectionRange(pos,pos)}catch{}}
  }
 })

 document.addEventListener('click',async ev=>{
  const target=ev.target.closest('[data-z]')
  if(!target)return
  const {z,id}=target.dataset
  const ctx=context(),{state:s,icon,esc}=ctx,tz=s.profile.timezone||'America/Lima'
  const today=localDateString(new Date(),tz)
  const selectedDay=focusState.day||today
  const redraw=()=>{render();document.querySelector('.datez[aria-pressed=true]')?.focus({preventScroll:true})}

  if(z==='today'||z==='day'){focusState.day=id||today;redraw();if(z==='day'&&matchMedia('(max-width:730px)').matches)document.querySelector('.dayz')?.scrollIntoView({block:'nearest'});return}
  if(z==='day-step'||z==='week-step'){const delta=Number(target.dataset.delta||0);if(Number.isFinite(delta)&&delta!==0){focusState.day=addDaysIso(selectedDay,delta);render()}return}
  if(z==='prev'||z==='next'){moveMonth(z==='next'?1:-1);return redraw()}
  if(z==='reveal'){focusState.day=id;switchSection('agenda');return}
  if(z==='clear-task-scope'){focusState.taskProject='';return render()}
  if(z==='clear-note-scope'){focusState.noteProject='';return render()}
  if(z==='project-tasks'||z==='project-notes'){
   const tasks=z==='project-tasks'
   if(document.querySelector('#dialog')?.open)closeDialog()
   focusState[tasks?'taskProject':'noteProject']=target.dataset.project||''
   if(tasks)focusState.taskFilter='open'
   switchSection(tasks?'todo':'memory')
   return
  }
  if(z==='task-filter'){focusState.taskFilter=id;return render()}
  if(z==='rem-filter'){focusState.reminderFilter=id;return render()}
  if(z==='del-filter'){focusState.delegateFilter=id;return render()}
  if(z==='aiu-agent'){focusState.aiuAgent=id;return render()}
  if(z==='aiu-today'){focusState.aiuDate=today;return render()}
  if(z==='aiu-clear-date'){focusState.aiuDate='';return render()}
  if(z==='proj-day-today'){focusState.projDay=today;return render()}

  if(z==='detail'){
   openPersonalDetailByRef(target.dataset.entryType,target.dataset.entryId,ctx,compact,announce)
   return
  }
  if(z==='project-detail'){
   openProjectDetailById(target.dataset.project||id,ctx,compact,announce)
   return
  }

  if(!active())return askLogin()

  if(z==='add-here'||z==='quick-add'){
    return compact(z==='quick-add'?'Añadir a Zafiro':'Añadir a este día',`<div class="zchoice">
      <button class="btn" data-z="new-event" data-date="${esc(selectedDay)}">${icon('calendar')} Cita en agenda</button>
      <button class="btn" data-z="new-task" data-date="${esc(selectedDay)}">${icon('square-check-big')} Tarea${z==='quick-add'?'':' con fecha'}</button>
      <button class="btn" data-z="new-reminder" data-date="${esc(selectedDay)}">${icon('bell')} Recordatorio</button>
      ${z==='quick-add'?`<button class="btn" data-z="new-memory">${icon('sticky-note')} Nota personal</button>`:''}
    </div>`)
  }

  if(z==='toggle'){
    const lockKey='task-toggle:'+id
    if(inFlight.has(lockKey))return
    const task=find(s.tasks,id)
    if(!task)return
    inFlight.add(lockKey);target.disabled=true
    try{
      const nextStatus=task.status==='done'?'todo':'done'
      const result=await mutateCloud('/tasks',{method:'PATCH',body:{id,status:nextStatus},summary:'Actualizar tarea',successMsg:nextStatus==='done'?'Tarea completada.':'Tarea reabierta.'})
      if(result.ok&&document.querySelector('#dialog')?.open)closeDialog()
    }finally{inFlight.delete(lockKey);if(target.isConnected)target.disabled=false}
    return
  }

  if(z==='del-task'){
    const task=find(s.tasks,id)
    if(!task)return
    const ok=await confirmHelper({
      title:'¿Retirar esta tarea?',
      text:`«${task.title}» dejará de aparecer en tus tareas y agenda. Los recordatorios no enviados vinculados se cancelarán.`,
      confirmText:'Retirar tarea',
      cancelText:'Cancelar',
      tone:'danger',
    })
    if(!ok)return
    const lockKey='task-del:'+id
    if(inFlight.has(lockKey))return
    inFlight.add(lockKey);target.disabled=true
    try{
      const res=await mutateCloud(`/tasks?id=${encodeURIComponent(id)}`,{method:'DELETE',summary:'Retirar tarea',successMsg:'Tarea retirada.'})
      if(res.ok&&document.querySelector('#dialog')?.open)closeDialog()
    }finally{inFlight.delete(lockKey);if(target.isConnected)target.disabled=false}
    return
  }

  if(z==='new-event'||z==='edit-event'){
    const evObj=z==='edit-event'?find(s.calendar_events,id):null
    if(z==='edit-event'&&!evObj)return
    const baseDay=target.dataset.date||selectedDay
    const startVal=evObj?toLocalInput(evObj.start_at,tz):`${baseDay}T16:00`
    const endVal=evObj?toLocalInput(evObj.end_at,tz):`${baseDay}T17:00`
    showForm(evObj?'Editar o reprogramar cita':'Nueva cita en agenda','personal-event',`
      <input name="id" type="hidden" value="${esc(evObj?.id||'')}">
      <label>Título<input name="title" maxlength="160" required placeholder="Ej. Cita médica" value="${esc(evObj?.title||'')}" autofocus></label>
      <label>Notas (opcional)<textarea name="description" maxlength="1000" rows="2" placeholder="Lugar o detalle">${esc(evObj?.description||'')}</textarea></label>
      <div class="split">
        <label>Inicio (${esc(tz)})<input name="start" type="datetime-local" required value="${esc(startVal)}"></label>
        <label>Fin (${esc(tz)})<input name="end" type="datetime-local" required value="${esc(endVal)}"></label>
      </div>
      <label class="aiu-check"><input name="all_day" type="checkbox" ${evObj?.all_day?'checked':''}> Todo el día</label>
      ${evObj?`<button type="button" class="text danger" data-z="cancel-event" data-id="${esc(evObj.id)}">Cancelar esta cita</button>`:''}`)
    return
  }

  if(z==='cancel-event'){
    const evObj=find(s.calendar_events,id)
    if(!evObj)return
    const ok=await confirmHelper({
      title:'¿Cancelar esta cita?',
      text:`«${evObj.title}» se cancelará y dejará de ocupar espacio en tu agenda.`,
      confirmText:'Cancelar cita',
      cancelText:'Volver',
      tone:'danger',
    })
    if(!ok)return
    const lockKey='ev-cancel:'+id
    if(inFlight.has(lockKey))return
    inFlight.add(lockKey);target.disabled=true
    try{
      const res=await mutateCloud('/calendar/events',{method:'PATCH',body:{id,status:'cancelled'},summary:'Cancelar cita',successMsg:'Cita cancelada.'})
      if(res.ok&&document.querySelector('#dialog')?.open)closeDialog()
    }finally{inFlight.delete(lockKey);if(target.isConnected)target.disabled=false}
    return
  }

  if(z==='new-reminder'||z==='edit-reminder'){
    const rem=z==='edit-reminder'?find(s.reminders,id):null
    if(z==='edit-reminder'&&!rem)return
    const baseDay=target.dataset.date||selectedDay
    const whenVal=rem?toLocalInput(rem.remind_at,tz):`${baseDay}T18:00`
    const effPriv=rem?.privacy_level||'personal'
    const effCh=rem?.channel==='whatsapp'?'whatsapp':'panel'
    const isConf=effPriv==='confidential'
    showForm(rem?'Editar o reprogramar recordatorio':'Nuevo recordatorio','personal-reminder',`
      <input name="id" type="hidden" value="${esc(rem?.id||'')}">
      <label>Recordatorio<input name="title" maxlength="160" required placeholder="Ej. Llamar al dentista" value="${esc(rem?.title||'')}" autofocus></label>
      <label>Detalle (opcional)<textarea name="message" maxlength="400" rows="2">${esc(rem?.message&&rem.message!==rem.title?rem.message:'')}</textarea></label>
      <label>Fecha y hora (${esc(tz)})<input name="remind_at" type="datetime-local" required value="${esc(whenVal)}"></label>
      <div class="split">
        <label>Canal<select name="channel" id="rem-channel"><option value="panel" ${effCh==='panel'?'selected':''}>Solo panel</option><option value="whatsapp" ${effCh==='whatsapp'?'selected':''} ${isConf?'disabled':''}>Panel + WhatsApp</option></select></label>
        <label>Privacidad<select name="privacy_level" id="rem-privacy">${Object.entries({personal:'Personal',private:'Privado',confidential:'Solo yo'}).map(([k,v])=>`<option value="${k}" ${effPriv===k?'selected':''}>${v}</option>`).join('')}</select></label>
      </div>
      <p id="rem-privacy-hint" class="muted" ${isConf?'':'hidden'}>Los recordatorios «Solo yo» permanecen solo en el panel (no se envían por WhatsApp).</p>
      ${rem&&!rem.send_started_at&&rem.status!=='cancelled'?`<button type="button" class="text danger" data-z="cancel-reminder" data-id="${esc(rem.id)}">Cancelar este recordatorio</button>`:''}`)
    return
  }

  if(z==='cancel-reminder'){
    const rem=find(s.reminders,id)
    if(!rem)return
    const ok=await confirmHelper({
      title:'¿Cancelar este recordatorio?',
      text:`«${rem.title}» no se enviará y dejará de aparecer en tu agenda activa.`,
      confirmText:'Cancelar recordatorio',
      cancelText:'Volver',
      tone:'danger',
    })
    if(!ok)return
    const lockKey='rem-cancel:'+id
    if(inFlight.has(lockKey))return
    inFlight.add(lockKey);target.disabled=true
    try{
      const res=await mutateCloud('/reminders',{method:'PATCH',body:{id,status:'cancelled'},summary:'Cancelar recordatorio',successMsg:'Recordatorio cancelado.'})
      if(res.ok&&document.querySelector('#dialog')?.open)closeDialog()
    }finally{inFlight.delete(lockKey);if(target.isConnected)target.disabled=false}
    return
  }

  if(z==='del-reminder'){
    const rem=find(s.reminders,id)
    if(!rem)return
    const ok=await confirmHelper({
      title:'¿Eliminar este recordatorio?',
      text:`Se eliminará «${rem.title}» de forma permanente.`,
      confirmText:'Eliminar',
      cancelText:'Volver',
      tone:'danger',
    })
    if(!ok)return
    const lockKey='rem-del:'+id
    if(inFlight.has(lockKey))return
    inFlight.add(lockKey);target.disabled=true
    try{
      const res=await mutateCloud(`/reminders?id=${encodeURIComponent(id)}`,{method:'DELETE',summary:'Eliminar recordatorio',successMsg:'Recordatorio eliminado.'})
      if(res.ok&&document.querySelector('#dialog')?.open)closeDialog()
    }finally{inFlight.delete(lockKey);if(target.isConnected)target.disabled=false}
    return
  }

  if(z==='new-task'||z==='edit-task'){
    const task=z==='edit-task'?find(s.tasks,id):null
    if(z==='edit-task'&&!task)return
    const due=task?.due_at?toLocalInput(task.due_at,tz):target.dataset.date?target.dataset.date+'T09:00':''
    const scopedProject=!task&&target.dataset.project?target.dataset.project:''
    showForm(task?'Editar tarea':scopedProject?'Nueva tarea del proyecto':'Nueva tarea personal','personal-task',`
      <input name="id" type="hidden" value="${esc(task?.id||'')}">
      <input name="project_id" type="hidden" value="${esc(task?task.project_id||'':scopedProject)}">
      <label>Tarea<input name="title" maxlength="240" required placeholder="¿Qué tienes pendiente?" value="${esc(task?.title||'')}" autofocus></label>
      <label>Detalle (opcional)<textarea name="description" maxlength="1000" rows="2" placeholder="Notas o pasos">${esc(task?.description||'')}</textarea></label>
      <label>Fecha límite · ${esc(tz)} (opcional)<input type="datetime-local" name="due" value="${esc(due)}"></label>
      ${task?`<label>Estado<select name="status">${Object.entries({todo:'Pendiente',in_progress:'En curso',done:'Completada',blocked:'Bloqueada'}).map(([k,v])=>`<option value="${k}" ${task.status===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <button type="button" class="text danger" data-z="del-task" data-id="${esc(task.id)}">Retirar esta tarea</button>`:''}`)
    return
  }

  if(z==='edit-profile'){
   const p=s.profile
   showForm('Editar mi perfil','personal-who',`<label>Nombre<input required maxlength="120" name="full_name" value="${esc(p.full_name)}"></label>
   <label>Quién soy<textarea name="bio" maxlength="1800" rows="4">${esc(p.bio||'')}</textarea></label>
   <label>Cómo trabajo<textarea name="working_style" rows="3">${esc(p.working_style||'')}</textarea></label>
   ${fields.map(([k,l])=>`<label>${l} · uno por línea<textarea name="${k}" rows="3">${esc((p[k]||[]).join('\n'))}</textarea></label>`).join('')}`)
   return
  }

  if(z==='new-memory'||z==='edit-memory'||z==='new-profile-mem'){
   const m=z==='edit-memory'?find(s.memories,id):null
   if(z==='edit-memory'&&!m)return
   const isProfNew=z==='new-profile-mem'
   const scopedProject=!m&&!isProfNew&&target.dataset.project?target.dataset.project:''
   const defaultCat=m?m.category:isProfNew?'preference':scopedProject?'project':'personal'
   const privOpts=Object.entries(privacyNames).map(([k,v])=>`<option value="${k}" ${(m?.privacy||'personal')===k?'selected':''}>${v}</option>`).join('')
   const showProfCats=isProfNew||(m&&['preference','instruction','fact'].includes(m.category)&&!m.project_id)
   showForm(m?(showProfCats?'Editar dato de perfil':'Editar nota'):isProfNew?'Añadir dato o preferencia':scopedProject?'Nueva nota del proyecto':'Nueva nota personal','personal-note',`
     <input type="hidden" name="id" value="${esc(m?.id||'')}">
     <input type="hidden" name="project_id" value="${esc(m?m.project_id||'':scopedProject)}">
     <label>Título<input name="title" required maxlength="160" value="${esc(m?.title||'')}" autofocus></label>
     <label>Contenido<textarea name="content" required rows="5" maxlength="3000">${esc(m?.content||'')}</textarea></label>
     ${showProfCats?`<label>Tipo<select name="category">${Object.entries(profileCategories).map(([k,v])=>`<option value="${k}" ${defaultCat===k?'selected':''}>${v}</option>`).join('')}</select></label>`:`<input type="hidden" name="category" value="${esc(defaultCat)}">`}
     <label>Privacidad<select name="privacy_level">${privOpts}</select></label>
     <p class="muted">${showProfCats?'Se guarda en tu perfil de Yo.':'Las notas no se añaden automáticamente a tu Agenda.'}</p>`)
  }
 })

 document.addEventListener('submit', async ev=>{
   const form=ev.target
   const formId=form.getAttribute('id')||''
   if(!formId.startsWith('personal-'))return
   ev.preventDefault()
   const lockKey='form:'+formId
   if(inFlight.has(lockKey))return
   const data=Object.fromEntries(new FormData(form))
   const tz=context().state.profile.timezone||'America/Lima'
   const btn=form.querySelector('[type=submit]')
   if(btn)btn.disabled=true
   inFlight.add(lockKey)

   try{
     if(formId==='personal-who'){
       for(const [key] of fields)data[key]=String(data[key]||'').split('\n').map(v=>v.trim()).filter(Boolean)
       const result=await mutateCloud('/profile',{method:'PATCH',body:data,summary:'Editar perfil',successMsg:'Perfil actualizado.'})
       if(form.isConnected&&(result.ok||result.persisted))closeDialog()
       else if(form.isConnected)errorInDialog(result.error)
       return
     }
     if(formId==='personal-note'){
       if(!String(data.title||'').trim()||!String(data.content||'').trim())return errorInDialog('Completa el título y el contenido.')
       if(data.content.length>3000)return errorInDialog('Esta nota supera los 3000 caracteres. Acórtala antes de guardar.')
       const isEdit=Boolean(data.id)
       const body={
         ...(isEdit?{id:data.id}:{project_id:data.project_id||null}),
         title:data.title.trim(),
         content:data.content.trim(),
         category:data.category||'personal',
         privacy_level:data.privacy_level||'personal',
       }
       const result=await mutateCloud('/memories',{method:isEdit?'PATCH':'POST',body,summary:isEdit?'Editar nota':'Crear nota',successMsg:'Nota guardada en Supabase.'})
       if(form.isConnected&&(result.ok||result.persisted))closeDialog()
       else if(form.isConnected)errorInDialog(result.error)
       return
     }
     if(formId==='personal-task'){
       if(!String(data.title||'').trim())return errorInDialog('Escribe un título para la tarea.')
       const isEdit=Boolean(data.id)
       const body={
         ...(isEdit?{id:data.id}:{project_id:data.project_id||null}),
         title:data.title.trim(),
         description:String(data.description||'').trim(),
         due_at:data.due?localInputToIso(data.due,tz):null,
         ...(isEdit&&data.status&&find(context().state.tasks,data.id)?.status!==data.status?{status:data.status}:{}),
       }
       const result=await mutateCloud('/tasks',{method:isEdit?'PATCH':'POST',body,summary:isEdit?'Editar tarea':'Crear tarea',successMsg:isEdit?'Tarea actualizada.':'Tarea guardada.'})
       if(form.isConnected&&(result.ok||result.persisted))closeDialog()
       else if(form.isConnected)errorInDialog(result.error)
       return
     }
     if(formId==='personal-event'){
       if(!String(data.title||'').trim())return errorInDialog('Escribe un título para la cita.')
       const startIso=localInputToIso(data.start,tz)
       const endIso=localInputToIso(data.end,tz)
       if(!startIso||!endIso||Date.parse(endIso)<Date.parse(startIso))return errorInDialog('La fecha y hora de fin deben ser posteriores o iguales al inicio.')
       const isEdit=Boolean(data.id)
       const body={
         ...(isEdit?{id:data.id}:{project_id:null,status:'confirmed'}),
         title:data.title.trim(),
         description:String(data.description||'').trim(),
         start_at:startIso,
         end_at:endIso,
         all_day:Boolean(form.querySelector('[name="all_day"]')?.checked),
       }
       const result=await mutateCloud('/calendar/events',{method:isEdit?'PATCH':'POST',body,summary:isEdit?'Editar cita':'Crear cita',successMsg:isEdit?'Cita actualizada.':'Cita guardada en tu agenda.'})
       if(form.isConnected&&(result.ok||result.persisted))closeDialog()
       else if(form.isConnected)errorInDialog(result.error)
       return
     }
     if(formId==='personal-reminder'){
       if(!String(data.title||'').trim())return errorInDialog('Escribe un título para el recordatorio.')
       const remindIso=localInputToIso(data.remind_at,tz)
       if(!remindIso||!Number.isFinite(Date.parse(remindIso)))return errorInDialog('Elige una fecha y hora válidas.')
       const privacyLevel=data.privacy_level||'personal'
       const channel=privacyLevel==='confidential'?'panel':(data.channel==='whatsapp'?'whatsapp':'panel')
       const isEdit=Boolean(data.id)
       const body={
         ...(isEdit?{id:data.id}:{project_id:null}),
         title:data.title.trim(),
         message:String(data.message||'').trim()||data.title.trim(),
         remind_at:remindIso,
         channel,
         privacy_level:privacyLevel,
       }
       const result=await mutateCloud('/reminders',{method:isEdit?'PATCH':'POST',body,summary:isEdit?'Editar recordatorio':'Crear recordatorio',successMsg:isEdit?'Recordatorio actualizado.':'Recordatorio programado.'})
       if(form.isConnected&&(result.ok||result.persisted))closeDialog()
       else if(form.isConnected)errorInDialog(result.error)
     }
   }finally{
     inFlight.delete(lockKey)
     if(form.isConnected&&btn)btn.disabled=false
   }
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
       <h2>Actividad de proyectos (${esc(pickedDay)})</h2>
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
 <button class="btn" data-orch="go" data-target="ai-updates">${icon('bell')} Encargos y novedades IA</button></div>
 <div class="zfields">${list.map(p=>{
   const st=projectStatus(p.status,p.archived===true)
   const langCls=cloudLangClass[p.primary_language]||''
   const langLabel=p.primary_language||'Proyecto'
   const openTasks=(s.tasks||[]).filter(t=>t.project_id===p.id&&openTask(t))
   const noteCount=(s.memories||[]).filter(m=>m.project_id===p.id).length
   const pToday=dayLog.filter(r=>r.project_id===p.id)
   const pLast=(s.daily_activity||[]).find(r=>r.project_id===p.id)
   const pDels=(s.delegated_tasks||[]).filter(d=>d.project_id===p.id&&d.status!=='cancelada')
   const nextStep=(Array.isArray(p.next_steps)&&p.next_steps[0])||(openTasks[0]?.title)||''
   return `<article class="pane recall cloud-card">
   <div class="cover cloud-cover"><img src="recursos/paisaje-${cover(p)}.webp" alt="" loading="lazy"><span class="private cloud-vis">${icon(p.visibility==='private'?'lock':'globe')}${p.visibility==='private'?'Privado':'Público'}</span><a class="icon cover-link" href="https://github.com/ilusionist21/${encodeURIComponent(p.name)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${esc(p.name)} en GitHub">${icon('arrow-up-right')}</a></div>
   <div class="cloud-body">
     <div class="cloud-meta"><span class="p-badge p-state-${st.key}"><i class="dot"></i>${esc(st.label)}</span><span class="language ${langCls}"><i class="dot"></i>${esc(langLabel)}</span></div>
     <button type="button" class="cloud-card-open" data-z="project-detail" data-project="${esc(p.id)}"><h2>${esc(p.name)}</h2></button>
     <p class="zbody">${esc(p.short_description||'Sin descripción')}</p>
     <div class="cloud-details">
       <small><b>Hoy:</b> ${pToday.length?esc(pToday.length+' registro(s)'):'Sin registro'}</small>
       <small><b>Último avance:</b> ${pLast?esc(formatLocalDateTime(pLast.occurred_at,tz)):(p.last_github_activity?esc(formatLocalDateTime(p.last_github_activity,tz)):'Sin datos')}</small>
       <small><button class="linkz" data-z="project-tasks" data-project="${esc(p.id)}">${openTasks.length} ${openTasks.length===1?'pendiente':'pendientes'}</button> · <button class="linkz" data-z="project-notes" data-project="${esc(p.id)}">${noteCount} ${noteCount===1?'nota':'notas'}</button>${pDels.length?` · <b>Agentes:</b> ${pDels.length}`:''}</small>
       ${nextStep?`<small><b>Siguiente paso:</b> ${esc(nextStep)}</small>`:''}
     </div>
     <div class="quick-row lower">
       <button class="linkz" data-z="new-task" data-project="${esc(p.id)}">${icon('plus')} Tarea</button>
       <button class="linkz" data-z="new-memory" data-project="${esc(p.id)}">${icon('sticky-note')} Nota</button>
       <button class="linkz" data-orch="log-progress" data-project="${esc(p.id)}">${icon('activity')} Avance</button>
     </div>
   </div>
   </article>`
 }).join('')}</div>
 <p id="no-recall" hidden>No hay proyectos que coincidan.</p>`
}
