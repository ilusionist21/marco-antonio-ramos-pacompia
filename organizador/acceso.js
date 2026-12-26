import { SESSION_KEY, getOwnerSession, loginOwnerSession, clearOwnerSession } from './orchestrator-store.js?v=14'
import { confirmAction } from './avisos.js?v=2'
export const mcpUrl='https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/proyectos-mcp'
const museMcpUrl='https://zafiro-mcp-oauth.cloudflare-oauth-proxy.workers.dev/proyectos-mcp'
const reportsApiUrl='https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/orchestrator-api/agents/reports'
const updatesApiUrl='https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/orchestrator-api/agents/updates'
const api=mcpUrl.replace('proyectos-mcp','zafiro-acceso')
const AGENT_BASE_PROMPT='Cuando Marco te encargue una tarea, regístrala en Zafiro al empezar, aunque la hayas recibido en este chat. Conserva la referencia que te devuelva. Informa con esa misma referencia cuando avances, te bloquees, necesites una decisión o termines. Resume lo que hiciste, lo que falta y el enlace al resultado si existe. Si Zafiro no confirma la recepción, conserva el mismo identificador de informe para el reintento y di que está pendiente. No afirmes que informaste sin acuse. No envíes conversaciones, contraseñas ni información ajena al encargo.\n\nCuando tengas una conversación nueva, una respuesta relevante, un resultado o una decisión pendiente que Marco haya autorizado comunicar, informa a Zafiro por la herramienta de novedades. Identifica el hilo si dispones de una referencia segura. Incluye únicamente los datos que puedas verificar y compartir. Si ya informaste de ese hecho, reutiliza la misma referencia. Confirma que Zafiro lo recibió solo cuando tengas su acuse. Si no puedes trabajar en segundo plano, explica esa limitación.'
const $=id=>document.getElementById(id)
let timer,expiration,ticketTime
export function accessGate(open){
  document.body.classList.toggle('private-lock',!open)
  clearTimeout(timer);clearTimeout(expiration);clearInterval(ticketTime)
  if(!open){
    document.title='Acceso · Zafiro'
    $('entry-pass').value=''
  }
}
async function rpc(op,args={}){
 const token=getOwnerSession()?.token
 const response=await fetch(api,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(24000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({op,...args})})
 if(!response.ok){
   if(response.status===429)throw Error('Demasiados intentos. Espera 10 minutos.')
   if(response.status===401)throw Error(op==='password'?'Contraseña incorrecta.':op==='enter'?'El código caducó o ya fue utilizado.':'La sesión no es válida.')
   throw Error('No se pudo conectar con Zafiro. Inténtalo de nuevo.')
 }
 return response.json()
}
export async function prepareLogin(refresh){
 const f=$('entry-form'),pass=$('entry-pass'),err=$('entry-error'),btn=$('enter')
 let busy=false
 async function login(fn){
   if(busy)return
   busy=true;btn.disabled=true;err.textContent='Verificando acceso…'
   try{
    const s=await fn()
    if(s?.token)sessionStorage.setItem(SESSION_KEY,JSON.stringify({token:s.token,expires_at:s.expires_at}))
    pass.value=''; pass.type='password';$('reveal').textContent='Mostrar'
    if(!await refresh())throw Error('No se pudo abrir tu espacio. Vuelve a intentarlo.')
    err.textContent=''
   }catch(e){err.textContent=e.name==='TypeError'?'Revisa tu conexión e inténtalo otra vez.':e.message}
   finally{busy=false;btn.disabled=false}
 }
 f.onsubmit=e=>{e.preventDefault();void login(()=>rpc('password',{password:pass.value}))}
 $('reveal').onclick=()=>{pass.type=pass.type==='password'?'text':'password';$('reveal').textContent=pass.type==='password'?'Mostrar':'Ocultar'}
 $('owner-file').onchange=async e=>{
   const file=e.target.files?.[0];e.target.value=''
   if(!file||file.size>2048)return
   await login(async()=>{await loginOwnerSession((await file.text()).trim(),'web-panel')})
 }
 const match=/^#entrar=([a-f0-9]{64})$/.exec(location.hash)
 if(match){
   history.replaceState(null,'',location.pathname+location.search)
   if(!getOwnerSession())return login(()=>rpc('enter',{ticket:match[1]}))
 }
 if(getOwnerSession())return login(async()=>null)
}
export function connections(){
 return `<div class="zlinks">
 <section class="pane" id="waConnect"><div class="entry-flag"><b></b> WhatsApp 2 · Baileys</div><h2>Vincular WhatsApp</h2>
 <p id="waStatus" role="status">Consultando el conector…</p>
 <canvas id="waQR" hidden aria-label="QR temporal para vincular WhatsApp"></canvas>
 <div id="waGuide"><ol><li>Abre WhatsApp con tu <strong>segundo número</strong>.</li><li>En Dispositivos vinculados, pulsa Vincular un dispositivo.</li><li>Escanea este código y escribe «Mis tareas» desde tu número principal.</li></ol></div>
 <p id="waNote"></p><button type="button" class="btn" id="waRetry">Actualizar estado</button>
 </section>
 <section class="pane"><div class="entry-flag"><b></b> Acceso móvil</div><h2>Entrar desde otro dispositivo</h2>
 <p>Genera un pase de 90 segundos. Escanéalo con la cámara de tu celular para abrir tu sesión de Zafiro.</p>
 <button type="button" class="btn primary" id="newMobile">Generar QR de acceso</button>
 <canvas id="mobileQR" aria-label="QR de un solo uso para abrir Zafiro" hidden></canvas>
 <p id="ticketClock" role="status"></p>
 <p class="footinfo">Cualquier persona con el QR vigente puede entrar. No lo compartas.</p>
 <hr><h2>Desde WhatsApp</h2>
 <p>«Agenda de hoy» · «Este mes» · «Mis proyectos» · «Quién soy» · «Mis tareas» · «Recuerda que…»</p>
 <p>Para crear un pendiente, escribe «Tarea: enviar informe | mañana 18:00».</p></section>
 <section class="pane mcp-pane" id="mcp-link"><div class="entry-flag"><b></b> Integraciones · Streamable HTTP</div><h2>Enlace MCP para otras IA</h2>
 <div class="linkrow"><code class="mcpurl" id="endpoint">${mcpUrl}</code><button class="btn" id="copyUrl">Copiar enlace</button></div>
 <p><strong>Clientes con autorización interactiva (OAuth 2.1):</strong> pega únicamente este enlace y autoriza en pantalla una vez, sin copiar claves manuales. El catálogo público o los permisos ampliados nunca se preseleccionan.</p>
 <p><strong>Solo para clientes que no admiten OAuth:</strong> crea una clave Bearer distinta para cada IA con el formulario siguiente y envíala en la cabecera <strong>Authorization: Bearer &lt;clave&gt;</strong>. Nunca pongas la clave en el enlace.</p>
 <form id="newClient"><label>Nombre del asistente<input name="client" placeholder="Ej. Asistente de investigación" required maxlength="36" minlength="2"></label>
 <label><input type="checkbox" name="scope" value="projects.read" checked> Leer proyectos públicos</label>
 <label><input type="checkbox" name="scope" value="projects.private.read"> Leer proyectos privados</label>
 <label><input type="checkbox" name="scope" value="projects.write"> Actualizar proyectos</label>
 <label><input type="checkbox" name="scope" value="tasks.read" checked> Leer tareas</label>
 <label><input type="checkbox" name="scope" value="tasks.write"> Crear y completar tareas</label>
 <label><input type="checkbox" name="scope" value="calendar.read" checked> Leer agenda</label>
 <label><input type="checkbox" name="scope" value="calendar.write"> Crear y mover eventos</label>
 <label><input type="checkbox" name="scope" value="memory.read" checked> Leer memoria</label>
 <label><input type="checkbox" name="scope" value="memory.write"> Guardar memoria</label>
 <label><input type="checkbox" name="scope" value="agents.read"> Ver estado de agentes</label>
 <label><input type="checkbox" name="scope" value="automations.read"> Consultar vigilancias web</label>
 <label><input type="checkbox" name="scope" value="delegations.report"> Informar encargos propios (mínimo privilegio)</label>
 <label><input type="checkbox" name="scope" value="updates.report"> Informar novedades de conversaciones (privadas por defecto)</label>
 <button class="btn" type="submit">Crear clave MCP</button></form>
 <div id="clientResult" hidden><p>Copia la clave ahora. Solo se muestra una vez.</p><div class="linkrow"><code id="newToken" class="mcpurl"></code><button class="btn" id="copyToken">Copiar clave</button><button class="btn" id="hideToken">Ocultar</button></div></div>
 <p id="clientNotice" role="status"></p><p class="footinfo">Las conexiones OAuth pueden registrarse con el nombre propio del cliente (no necesariamente «Muse»). Puedes identificarlas y revocarlas aquí sin emitir otra clave.</p><div id="clientList"></div>
 </section>
 <section class="pane mcp-pane" id="external-agents-bridge"><div class="entry-flag"><b></b> Puente externo · Dots, Muse y GPT</div><h2>Agentes externos (encargos y novedades)</h2>
 <p>Usa una clave mínima exclusiva (<code>delegations.report</code>, <code>updates.report</code>): permite registrar encargos y novedades de conversaciones sin leer tu catálogo privado, agenda ni memoria.</p>
 <div class="linkrow"><code class="mcpurl" id="reportsEndpoint">${reportsApiUrl}</code><button class="btn" id="copyReportsUrl">Copiar URL encargos</button></div>
 <div class="linkrow"><code class="mcpurl" id="updatesEndpoint">${updatesApiUrl}</code><button class="btn" id="copyUpdatesUrl">Copiar URL novedades</button></div>
 <div class="bridge-grid" id="externalAgentCards">
   <article class="sub-card">
     <div class="card-head"><strong>Dots</strong><span class="p-badge p-state-unknown" data-agent-badge="dots"><i class="dot"></i>Sin vincular</span></div>
     <p class="muted prose">Plataforma pendiente de confirmar. Puede enviar informes al invocar la herramienta MCP o la API con cabecera Bearer cuando el cliente lo admita; no presupone avisos automáticos en segundo plano ni lectura de conversaciones.</p>
     <button type="button" class="btn primary" data-issue-agent="dots">Crear clave mínima para Dots</button>
   </article>
   <article class="sub-card">
     <div class="card-head"><strong>Muse</strong><span class="p-badge p-state-review" data-agent-badge="muse"><i class="dot"></i>Enlace disponible</span></div>
     <p class="muted prose">Pega únicamente este enlace MCP en Muse y autoriza el acceso en pantalla una vez si el cliente admite autorización interactiva. El estado distingue enlace disponible, autorizado, primer uso y primer informe; nunca presupone lectura automática de otras conversaciones ni vinculación real por el nombre de la conexión.</p>
     <div class="linkrow"><code class="mcpurl" id="museMcpEndpoint">${museMcpUrl}</code><button type="button" class="btn primary" id="copyMuseMcp">Copiar enlace MCP</button></div>
     <small class="muted" id="museStatusNote">Enlace preparado (mismo origen OAuth). Pendiente de autorización real en Muse.</small>
   </article>
 </div>
 <div class="prompt-box">
   <div class="card-head"><strong>Instrucción base persistente para cada agente</strong><button type="button" class="btn" id="copyAgentPrompt">Copiar instrucción</button></div>
   <p class="muted prose" id="agentBasePrompt">${AGENT_BASE_PROMPT}</p>
 </div>
 </section></div>`
}
async function draw(canvas,text){
 await window.QRLocal.toCanvas(canvas,text,{width:420,margin:4,errorCorrectionLevel:'M'})
 canvas.hidden=false
}
function erase(canvas){canvas.hidden=true;canvas.width=1;canvas.height=1}
export function mountConnections(announce){
 const wa=$('waQR'),mobile=$('mobileQR'),status=$('waStatus'),notice=$('clientNotice'),form=$('newClient')
 const visible=()=>wa.isConnected&&getOwnerSession()
 let last='',inFlight=false
 async function refresh(){
   if(!visible()||inFlight)return
   clearTimeout(timer);inFlight=true
   let delay=4500
   try{
    const r=await rpc('whatsapp')
    if(!visible())return
    const ok=r.state==='CONNECTED'
    $('waGuide').hidden=ok
    $('waNote').textContent=r.host==='local'?'Conector local · Mantén la PC encendida.':r.host==='render'?'Render · La instancia gratuita puede entrar en reposo.':'Sin conexión reciente.'
    if(r.qr&&Date.parse(r.expires)>Date.now()){
      if(last!==r.qr||wa.hidden){await draw(wa,r.qr);last=r.qr}
      status.textContent='Escanea con WhatsApp. El código se actualiza solo.'
      clearTimeout(expiration)
      expiration=setTimeout(()=>{erase(wa);last='';status.textContent='Actualizando código…'},Math.max(0,Date.parse(r.expires)-Date.now()))
    }else{
      clearTimeout(expiration);erase(wa);last=''
      status.textContent=ok?'WhatsApp conectado. Envía «Ayuda» desde tu número principal.':r.state==='OFFLINE'?'El conector está desconectado.':r.state==='ERROR'?'Revisa la sesión en WhatsApp.':'Esperando un código nuevo…'
      delay=ok?25000:5000
    }
   }catch(e){erase(wa);status.textContent=e.message}
   finally{inFlight=false;if(visible())timer=setTimeout(refresh,delay)}
 }
 $('waRetry').onclick=refresh;refresh()
 const issue=$('newMobile'),clock=$('ticketClock')
 issue.onclick=async()=>{
   issue.disabled=true;clearInterval(ticketTime)
   const cancel=!mobile.hidden
   erase(mobile)
   try{
    const r=await rpc(cancel?'cancel':'ticket')
    if(!visible())return
    if(cancel){clock.textContent='Código anulado.';issue.textContent='Generar QR de acceso';return}
    await draw(mobile,'https://ilusionist21.github.io/marco-antonio-ramos-pacompia/organizador/?v=7#entrar='+r.ticket)
    issue.textContent='Anular QR'
    const tick=()=>{
      const sec=Math.ceil((Date.parse(r.expires_at)-Date.now())/1000)
      clock.textContent=sec>0?'Un solo uso · '+sec+' s restantes':'Código caducado.'
      if(sec<=0){clearInterval(ticketTime);erase(mobile);issue.textContent='Generar QR de acceso'}
    }
    ticketTime=setInterval(tick,1000);tick()
   }catch(e){clock.textContent=e.message}
   finally{issue.disabled=false}
 }
 function copy(id){return async()=>{try{await navigator.clipboard.writeText($(id).textContent);announce(id==='endpoint'||id==='museMcpEndpoint'?'Enlace MCP copiado':id==='reportsEndpoint'?'URL de encargos copiada':id==='updatesEndpoint'?'URL de novedades copiada':id==='agentBasePrompt'?'Instrucción copiada':'Clave copiada','success')}catch{announce('Selecciona y copia el texto manualmente.','warning')}}}
 $('copyUrl').onclick=copy('endpoint');$('copyMuseMcp').onclick=copy('museMcpEndpoint');$('copyToken').onclick=copy('newToken');$('copyReportsUrl').onclick=copy('reportsEndpoint');$('copyUpdatesUrl').onclick=copy('updatesEndpoint');$('copyAgentPrompt').onclick=copy('agentBasePrompt')
 $('hideToken').onclick=()=>{$('newToken').textContent='';$('clientResult').hidden=true}
 document.querySelectorAll('[data-issue-agent]').forEach(btn=>{
   btn.onclick=async()=>{
     const agent=btn.dataset.issueAgent
     btn.disabled=true
     try{
       const r=await rpc('create',{name:agent,preset:'external_agent'})
       if(!visible())return
       $('newToken').textContent=r.bearer;$('clientResult').hidden=false
       $('clientResult').scrollIntoView({block:'center'})
       notice.textContent=`Clave mínima creada para ${agent} (delegations.report y updates.report). Cópiala ahora.`
       await list()
     }catch(e){notice.textContent=e.message;announce(e.message,'error')}
     finally{btn.disabled=false}
   }
 })
 async function list(){
   const {items}=await rpc('clients')
   if(!visible())return
   for(const target of ['dots','muse']){
     const badge=document.querySelector(`[data-agent-badge="${target}"]`)
     if(!badge)continue
     const matches=items.filter(it=>String(it.client_name).toLowerCase()===target||String(it.client_name).toLowerCase().startsWith(target+'-'))
     const canReport=matches.some(it=>Array.isArray(it.scopes)&&(it.scopes.includes('updates.report')||it.scopes.includes('delegations.report')))
     const reported=matches.some(it=>Number(it.reports_count||0)>0 || Number(it.updates_count||0)>0)
     const oauthAuthorized=matches.some(it=>it.auth_method==='oauth')
     const oauthUsed=matches.some(it=>it.auth_method==='oauth' && it.last_used_at)
     const museNote=$('museStatusNote')
     if(reported){
       badge.className='p-badge p-state-done';badge.innerHTML='<i class="dot"></i>Primer informe recibido'
       if(target==='muse'&&museNote)museNote.textContent='Se registró al menos un informe. Confirma que corresponda al producto Muse real.'
     }
     else if(target==='muse' && oauthUsed){
       badge.className='p-badge p-state-review';badge.innerHTML='<i class="dot"></i>Primer uso registrado'
       if(museNote)museNote.textContent='Se detectó uso OAuth con un nombre coincidente. Confirma en la lista si corresponde a Muse real.'
     }
     else if(target==='muse' && oauthAuthorized){
       badge.className='p-badge p-state-review';badge.innerHTML='<i class="dot"></i>Autorizado (sin uso)'
       if(museNote)museNote.textContent='Hay una autorización OAuth pendiente de su primera consulta MCP.'
     }
     else if(target==='muse'){
       badge.className='p-badge p-state-review';badge.innerHTML='<i class="dot"></i>Enlace disponible'
       if(museNote)museNote.textContent='Enlace preparado (mismo origen OAuth). Pendiente de autorización real en Muse.'
     }
     else if(canReport){badge.className='p-badge p-state-review';badge.innerHTML='<i class="dot"></i>Clave de informe creada (sin informes)'}
     else if(matches.length>0){badge.className='p-badge p-state-unknown';badge.innerHTML='<i class="dot"></i>Sin permiso de informe'}
     else{badge.className='p-badge p-state-unknown';badge.innerHTML='<i class="dot"></i>Sin vincular'}
   }
   const box=$('clientList');box.replaceChildren()
   const syncNames={available_for_query:'Disponible para consulta',context_retrieved:'Contexto recuperado',confirmed:'Confirmado',pending_update:'Pendiente',sent:'Enviado',sync_error:'Error'}
   for(const item of items){
     const row=document.createElement('div'),info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small')
     row.className='mcp-client'
     const methodTag=item.auth_method==='oauth'?' · OAuth':''
     title.textContent=item.client_name+methodTag+(item.max_privacy_level==='private'?' · Privado':'')
     const used=item.last_used_at?new Date(item.last_used_at).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'}):'Sin actividad'
     const ackSeq=Number(item.last_confirmed_seq||0)
     const sync=syncNames[item.sync_status]||item.sync_status||'Sin registro'
     const channel=item.supports_direct_push?'Recibe avisos automáticos':'Consulta al abrir sesión'
     const pending=Number(item.pending_events_count||0)
     const repTxt=Number(item.reports_count||0)>0?` · Encargos: ${item.reports_count}`:''
     const updTxt=Number(item.updates_count||0)>0?` · Novedades: ${item.updates_count}`:''
     const scopes=Array.isArray(item.scopes)?item.scopes.join(', '):''
     meta.textContent=`${channel} · Última consulta: ${used} · Confirmado: #${ackSeq} · ${sync} · Pendientes: ${pending}${repTxt}${updTxt} · Permisos: ${scopes}`
     meta.style.display='block';meta.style.opacity='0.78'
     info.append(title,meta);row.append(info)
     if(item.revocable){
       const revoke=document.createElement('button')
       revoke.type='button';revoke.className='btn';revoke.textContent='Revocar'
       revoke.onclick=async()=>{
         const ok=await confirmAction({
           title:'¿Revocar el acceso?',
           text:`La clave de ${item.client_name} dejará de funcionar de inmediato.`,
           confirmText:'Revocar acceso',
           cancelText:'Cancelar',
           tone:'danger',
         })
         if(!ok||!visible())return
         revoke.disabled=true
         try{await rpc('revoke',{id:item.id});$('hideToken').click();announce('Acceso revocado.','success');await list()}catch(e){notice.textContent=e.message;announce(e.message,'error')}
         finally{revoke.disabled=false}
       }
       row.append(revoke)
     }
     box.append(row)
   }
 }
 form.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation()
  const d=new FormData(form),name=d.get('client').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const scopes=d.getAll('scope').map(String)
  if(!/^[a-zA-Z0-9_ -]{2,36}$/.test(name)){notice.textContent='Usa letras, espacios o números en el nombre.';return}
  if(!scopes.length){notice.textContent='Selecciona al menos un permiso.';return}
  const button=form.querySelector('button');button.disabled=true
  try{
    const r=await rpc('create',{name,scopes,private:scopes.includes('projects.private.read')})
    if(!visible())return
    $('newToken').textContent=r.bearer;$('clientResult').hidden=false;notice.textContent='';form.reset();await list()
  }catch(e){notice.textContent=e.message}finally{button.disabled=false}
 }
 list().catch(e=>notice.textContent=e.message)
}
