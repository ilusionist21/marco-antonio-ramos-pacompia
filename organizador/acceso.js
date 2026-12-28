import { SESSION_KEY, getOwnerSession, hasAndroidBridge, loginOwnerSession } from './orchestrator-store.js?v=22'
import { confirmAction, showAuthAlert, showWelcomeAlert } from './avisos.js?v=3'

// Public same-origin OAuth 2.1 + MCP link recommended for every new AI connection.
export const publicMcpUrl='https://zafiro-mcp-oauth.cloudflare-oauth-proxy.workers.dev/proyectos-mcp'

// Internal Supabase backend routes kept strictly separate from publicMcpUrl.
const SUPABASE_FUNCTIONS_BASE='https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1'
const api=`${SUPABASE_FUNCTIONS_BASE}/zafiro-acceso`
const reportsApiUrl=`${SUPABASE_FUNCTIONS_BASE}/orchestrator-api/agents/reports`
const updatesApiUrl=`${SUPABASE_FUNCTIONS_BASE}/orchestrator-api/agents/updates`
const AGENT_BASE_PROMPT="Informa a Zafiro automáticamente de los encargos que te dé Marco y de las novedades relevantes que puedas observar. Usa informar_encargo al recibir un encargo, cuando avances, te bloquees, necesites una decisión o termines. Conserva external_ref para el encargo y usa un report_id por cambio. Para una conversación nueva, una respuesta importante o un resultado sin encargo, usa informar_novedad una vez por hecho con external_ref estable. Si eres Dot de ChatGPT utiliza agente dot y nombre_declarado Dot de ChatGPT. Para ChatGPT usa agente gpt y para Muse usa muse. Las demás IA deben indicar su propio nombre. Incluye solo título, resumen breve en español y el siguiente paso. Usa privacidad private. Omite secretos, transcripciones, datos de terceros y contenido confidencial. No envíes dos informes del mismo hecho ni escribas directamente a WhatsApp. Zafiro lo notificará a Marco. Si falta el acuse, reutiliza los mismos identificadores al reintentar. Distingue entre recibido por Zafiro y entregado por WhatsApp. Si no puedes informar automáticamente, avísame del motivo."
const $=id=>document.getElementById(id)
let timer,expiration,ticketTime
export function accessGate(open){
  document.body.classList.toggle('private-lock',!open)
  clearTimeout(timer);clearTimeout(expiration);clearInterval(ticketTime)
  if(!open){
    document.title='Acceso · Zafiro'
    $('entry-pass').value='';$('entry-pass').type='password';$('reveal').textContent='Mostrar'
  }
}
function makeAccessError(message, alert) {
  const err = new Error(message)
  err.alert = alert
  return err
}
async function rpc(op,args={}){
 const token=getOwnerSession()?.token
 const response=await fetch(api,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(24000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({op,...args})})
 if(!response.ok){
   if(response.status===429)throw makeAccessError('Demasiados intentos. Espera 10 minutos.',{tone:'warning',title:'Demasiados intentos',text:'Espera 10 minutos antes de volver a intentar.'})
   if(response.status===401){
     if(op==='password')throw makeAccessError('Contraseña incorrecta. Vuelve a intentarlo.',{tone:'error',title:'Contraseña incorrecta',text:'Revisa tu contraseña y vuelve a intentarlo.'})
     if(op==='enter')throw makeAccessError('El código caducó o ya fue utilizado.',{tone:'error',title:'Código caducado o usado',text:'Genera un nuevo QR de acceso desde tu PC e inténtalo de nuevo.'})
     throw makeAccessError('La sesión no es válida.',{tone:'error',title:'Sesión no válida',text:'Vuelve a iniciar sesión para continuar.'})
   }
   throw makeAccessError('No se pudo conectar con Zafiro. Inténtalo de nuevo.',{tone:'error',title:'Error del servicio',text:'No se pudo conectar con Zafiro en este momento. Vuelve a intentarlo en unos segundos.'})
 }
 return response.json()
}
export async function prepareLogin(refresh){
 const f=$('entry-form'),pass=$('entry-pass'),err=$('entry-error'),btn=$('enter')
 let busy=false
 async function login(fn,isManual=true){
   if(busy)return
   busy=true;btn.disabled=true;err.textContent='Verificando acceso…'
   try{
    const s=await fn()
    if(s?.token)sessionStorage.setItem(SESSION_KEY,JSON.stringify({token:s.token,expires_at:s.expires_at}))
    pass.value=''; pass.type='password';$('reveal').textContent='Mostrar'
    const opened=await refresh()
    if(!opened){
      if(!isManual && hasAndroidBridge()){
        err.textContent='Sin conexión · reintentaremos cuando vuelva internet.'
        return
      }
      throw makeAccessError('No se pudo abrir tu espacio. Vuelve a intentarlo.',{tone:'error',title:'No se pudo abrir tu espacio',text:'Comprueba tu conexión y vuelve a intentarlo.'})
    }
    err.textContent=''
    if(isManual){
      void showWelcomeAlert('Marco')
    }
   }catch(e){
    if(pass.type==='text'){$('reveal').textContent='Mostrar';pass.type='password'}
    const isOffline=e?.name==='TypeError'||e?.name==='AbortError'||e?.name==='TimeoutError'
    const msg=isOffline?'Sin conexión. Reintentaremos cuando vuelva internet.':(e?.message||'No se pudo iniciar sesión.')
    err.textContent=msg
    if(isManual){
      const alertOpts=isOffline
        ?{tone:'warning',title:'Sin conexión',text:'Reintentaremos cuando vuelva internet. Si tu celular está vinculado, no perderás tu sesión.',returnFocusTo:pass}
        :(e?.alert?{...e.alert,returnFocusTo:pass}:{tone:'error',title:'No se pudo iniciar sesión',text:msg,returnFocusTo:pass})
      void showAuthAlert(alertOpts)
    }
   }
   finally{busy=false;btn.disabled=false}
 }
 f.onsubmit=e=>{e.preventDefault();void login(()=>rpc('password',{password:pass.value}),true)}
 $('reveal').onclick=()=>{pass.type=pass.type==='password'?'text':'password';$('reveal').textContent=pass.type==='password'?'Mostrar':'Ocultar'}
 $('owner-file').onchange=async e=>{
   const file=e.target.files?.[0];e.target.value=''
   if(!file||file.size>2048){
     if(file)void showAuthAlert({tone:'error',title:'Archivo no válido',text:'Selecciona tu archivo Mi-Zafiro.key vigente.',returnFocusTo:pass})
     return
   }
   await login(async()=>{
     try{
       await loginOwnerSession((await file.text()).trim(),'web-panel')
     }catch(errFile){
       if(errFile?.name==='TypeError')throw errFile
       throw makeAccessError(errFile?.message||'Archivo no válido.',{tone:'error',title:'Archivo no válido',text:'Selecciona tu archivo Mi-Zafiro.key vigente o usa tu contraseña.'})
     }
   },true)
 }
 const match=/^#entrar=([a-f0-9]{64})$/.exec(location.hash)
 if(match){
   history.replaceState(null,'',location.pathname+location.search)
   if(!getOwnerSession())return login(()=>rpc('enter',{ticket:match[1]}),true)
 }
 if(getOwnerSession())return login(async()=>null,false)
}
function formatStamp(iso){
 if(!iso)return''
 const d=new Date(iso)
 if(!Number.isFinite(d.getTime()))return''
 return d.toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
}
function latestTimestamp(a,b){
 const ta=a?Date.parse(a):NaN,tb=b?Date.parse(b):NaN
 if(!Number.isFinite(ta))return Number.isFinite(tb)?b:null
 if(!Number.isFinite(tb))return a
 return ta>=tb?a:b
}
function connectionStage(item){
 const reports=Number(item.reports_count||0)+Number(item.updates_count||0)
 if(reports>0)return{label:'Primer informe recibido',cls:'p-state-done'}
 if(item.last_used_at)return{label:'Primer uso registrado',cls:'p-state-active'}
 if(item.auth_method==='oauth')return{label:'Autorizado (sin uso)',cls:'p-state-review'}
 return{label:'Enlace disponible',cls:'p-state-unknown'}
}
export function connections(){
 return `<div class="zlinks">
 <section class="pane mcp-pane" id="mcp-link">
   <div class="entry-flag"><b></b> Zafiro · MCP</div>
   <h2>Conectar una IA a Zafiro</h2>
   <p>Usa el mismo enlace en ChatGPT, Dot, Muse, Gemini o Codex. Cuando tu IA informe una novedad, Zafiro te avisará por WhatsApp.</p>
   <div class="linkrow"><code class="mcpurl" id="endpoint">${publicMcpUrl}</code><button type="button" class="btn primary" id="copyUrl">Copiar enlace MCP</button></div>
   <a class="linkz" href="recursos/zafiro-255x256.png" download="Zafiro.png">Descargar logo para ChatGPT · PNG de 255 × 256</a>
   <div class="access-modes">
     <div><strong>Catálogo público</strong><p>Explora repositorios de GitHub por nombre, descripción o lenguaje. No necesitas iniciar sesión.</p>
     <a href="${publicMcpUrl}" target="_blank" rel="noopener noreferrer" class="linkz">Explorar proyectos ↗</a></div>
     <div><strong>Tu espacio personal</strong><p>Usa OAuth. Elige «Informar encargos propios» e «Informar de conversaciones nuevas». Guarda la instrucción de abajo en tu asistente.</p>
     <a class="linkz" href="#connected-ais" id="manageAI">Ver conexiones ↓</a></div>
   </div>
   <details class="mcp-advanced"><summary>Instrucción para avisos automáticos</summary>
     <div class="prompt-box">
       <div class="card-head"><strong>Instrucción para ChatGPT, Dot y otras IA</strong><button type="button" class="btn" id="copyAgentPrompt">Copiar instrucción</button></div>
       <p class="muted prose" id="agentBasePrompt">${AGENT_BASE_PROMPT}</p>
     </div>
   </details>
   <details class="mcp-advanced"><summary>Cómo usarlo en tu asistente</summary>
     <p>Para consultar GitHub, añade el enlace como servidor MCP remoto sin autenticación y pide «Explora mis proyectos». Si tu aplicación admite vistas interactivas, verás el catálogo dentro del chat.</p>
     <p>Para usar las funciones personales, selecciona OAuth. Marca «Leer proyectos públicos» para incluir sus estados y descripciones de Zafiro. Las conexiones que ya tengas siguen funcionando.</p>
     <p>En Gemini, la disponibilidad depende de la cuenta y el país. Gemini CLI también admite MCP. Los accesos del Centro de IA se administran por separado.</p>
   </details>
 </section>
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
 <p>«¿Qué tengo hoy?» · «Mis proyectos» · «¿Qué me dijo Gemini hoy?» · «¿Qué terminó Codex?» · «¿Qué tengo pendiente con ChatGPT?» · «¿Qué conversaciones nuevas me avisó Muse?»</p>
 <p>Atajo directo: «Tarea: enviar informe | mañana 18:00».</p></section>
 <section class="pane mcp-pane" id="connected-ais">
   <div class="entry-flag"><b></b> Acceso privado</div>
   <h2>Conexiones autorizadas</h2>
   <p class="footinfo">Cada asistente conserva sus propios permisos. Puedes revocar una conexión sin afectar a las demás.</p>
   <p id="clientNotice" role="status"></p>
   <div id="clientList"></div>
 </section>
 <section class="pane mcp-pane" id="linked-devices">
   <div class="entry-flag"><b></b> Dispositivos persistentes</div>
   <h2>Celulares vinculados</h2>
   <p class="footinfo">Cada teléfono vinculado conserva su propia clave segura en Android Keystore. Si pierdes un celular, revócalo aquí sin afectar a los demás.</p>
   <p id="deviceNotice" role="status"></p>
   <div id="deviceList"></div>
 </section>
 <section class="pane mcp-pane">
   <details class="mcp-advanced" id="mcp-advanced-options">
     <summary>Opciones avanzadas para integraciones manuales</summary>
     <p class="muted prose">Solo para asistentes que no admitan autorización interactiva OAuth. Crea una clave Bearer distinta por asistente y envíala en la cabecera <strong>Authorization: Bearer &lt;clave&gt;</strong>. Nunca pongas una clave en el enlace.</p>
     <form id="newClient"><label>Nombre del asistente<input name="client" placeholder="Ej. Mi asistente de investigación" required maxlength="36" minlength="2"></label>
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
     <button class="btn" type="submit">Crear clave MCP manual</button></form>
     <div id="clientResult" hidden><p>Copia la clave ahora. Solo se muestra una vez.</p><div class="linkrow"><code id="newToken" class="mcpurl"></code><button type="button" class="btn" id="copyToken">Copiar clave</button><button type="button" class="btn" id="hideToken">Ocultar</button></div></div>
     <hr>
     <p class="muted prose">URLs REST internas para clientes con clave Bearer sin MCP:</p>
     <div class="linkrow"><code class="mcpurl" id="reportsEndpoint">${reportsApiUrl}</code><button type="button" class="btn" id="copyReportsUrl">Copiar URL encargos</button></div>
     <div class="linkrow"><code class="mcpurl" id="updatesEndpoint">${updatesApiUrl}</code><button type="button" class="btn" id="copyUpdatesUrl">Copiar URL novedades</button></div>
     <hr>
   </details>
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
    await draw(mobile,'https://ilusionist21.github.io/marco-antonio-ramos-pacompia/organizador/?v=23#entrar='+r.ticket)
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
 function copy(id){return async()=>{try{await navigator.clipboard.writeText($(id).textContent);announce(id==='endpoint'?'Enlace MCP copiado':id==='reportsEndpoint'?'URL de encargos copiada':id==='updatesEndpoint'?'URL de novedades copiada':id==='agentBasePrompt'?'Instrucción copiada':'Clave copiada','success')}catch{announce('Selecciona y copia el texto manualmente.','warning')}}}
 $('manageAI').onclick=e=>{e.preventDefault();$('connected-ais').scrollIntoView({block:'start'})}
 $('copyUrl').onclick=copy('endpoint');$('copyToken').onclick=copy('newToken');$('copyReportsUrl').onclick=copy('reportsEndpoint');$('copyUpdatesUrl').onclick=copy('updatesEndpoint');$('copyAgentPrompt').onclick=copy('agentBasePrompt')
 $('hideToken').onclick=()=>{$('newToken').textContent='';$('clientResult').hidden=true}
 async function list(){
   const {items}=await rpc('clients')
   if(!visible())return
   const box=$('clientList');box.replaceChildren()
   if(!items.length){
     const empty=document.createElement('p')
     empty.className='noitems'
     empty.textContent='Aún no hay conexiones autorizadas. Pega el enlace MCP superior en tu asistente para empezar.'
     box.append(empty)
     return
   }
   const syncNames={available_for_query:'Disponible para consulta',context_retrieved:'Contexto recuperado',confirmed:'Confirmado',pending_update:'Pendiente',sent:'Enviado',sync_error:'Error'}
   for(const item of items.slice().sort((a,b)=>Number(b.revocable)-Number(a.revocable))){
     const row=document.createElement('div'),info=document.createElement('div'),head=document.createElement('div'),title=document.createElement('strong'),stage=document.createElement('span'),meta=document.createElement('small')
     row.className='mcp-client'
     head.className='mcp-client-head'
     const methodTag=!item.revocable?' · Interna':item.auth_method==='oauth'?' · OAuth':' · Clave manual'
     const label=String(item.client_name).replace(/^ia-/,'').replace(/-[a-f0-9]{6}$/,'')
     const name=({chatgpt:'ChatGPT',codex:'Codex',whatsapp:'WhatsApp','sync-actions':'GitHub',panel:'Panel'})[label]||label.replace(/-/g,' ').replace(/(^| )\w/g,v=>v.toUpperCase())
     title.textContent=name + methodTag
     const st=connectionStage(item)
     stage.className='p-badge '+st.cls
     stage.innerHTML='<i class="dot"></i>'+st.label
     head.append(title,stage)
     const used=formatStamp(item.last_used_at)||'Sin actividad'
     const lastRepIso=latestTimestamp(item.last_report_at,item.last_update_at)
     const lastRep=formatStamp(lastRepIso)||'Sin informes'
     const ackSeq=Number(item.last_confirmed_seq||0)
     const sync=syncNames[item.sync_status]||item.sync_status||'Sin registro'
     const channel=item.supports_direct_push?'Notificación automática':'Consulta al iniciar / informe en charla'
     const pending=Number(item.pending_events_count||0)
     const repCount=Number(item.reports_count||0)
     const updCount=Number(item.updates_count||0)
     const scopes=Array.isArray(item.scopes)&&item.scopes.length?item.scopes.join(', '):'ninguno'
     meta.className='mcp-client-meta'
     meta.textContent=`Último acceso · ${used}   /   Último informe · ${lastRep}`
     const details=document.createElement('details'),labelDetails=document.createElement('summary')
     labelDetails.textContent='Permisos y actividad'
     details.append(labelDetails)
     for(const line of [item.client_name+' · '+channel, 'Permisos · '+scopes, `${repCount} encargos · ${updCount} novedades · ${pending} pendientes`,sync+' · #'+ackSeq]){
       const small=document.createElement('small');small.className='mcp-client-meta';small.textContent=line;details.append(small)
     }
     info.append(head,meta,details);row.append(info)
     if(item.revocable){
       const revoke=document.createElement('button')
       revoke.type='button';revoke.className='btn';revoke.textContent='Revocar'
       revoke.onclick=async()=>{
         const ok=await confirmAction({
           title:'¿Revocar el acceso?',
           text:`La conexión de ${item.client_name} dejará de funcionar de inmediato. Las demás conexiones seguirán activas.`,
           confirmText:'Revocar acceso',
           cancelText:'Cancelar',
           tone:'danger',
         })
         if(!ok||!visible())return
         revoke.disabled=true
         try{await rpc('revoke',{id:item.id});$('hideToken').click();announce('Acceso revocado. Las demás conexiones siguen activas.','success');await list()}catch(e){notice.textContent=e.message;announce(e.message,'error')}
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
    void showAuthAlert({tone:'success',title:'Conexión creada',text:'Copia la clave ahora desde la pantalla. Solo se muestra una vez y no se incluye en este aviso.',timer:2400,confirmText:'Listo'})
  }catch(e){
    notice.textContent=e.message
    void showAuthAlert({tone:'error',title:'No se pudo crear la conexión',text:e.message||'Revisa el nombre y los permisos e inténtalo de nuevo.'})
  }finally{button.disabled=false}
 }
 list().catch(e=>notice.textContent=e.message)
 async function listDevices(){
   const box=$('deviceList'),devNotice=$('deviceNotice')
   if(!box)return
   try{
     const {items}=await rpc('devices_list')
     if(!visible())return
     box.replaceChildren()
     if(!items?.length){
       const empty=document.createElement('p')
       empty.className='noitems'
       empty.textContent='No hay celulares vinculados todavía. Inicia sesión desde Zafiro Control v1.0.4+ para vincular el tuyo.'
       box.append(empty)
       return
     }
     for(const dev of items){
       const row=document.createElement('div'),info=document.createElement('div'),head=document.createElement('div'),title=document.createElement('strong'),badge=document.createElement('span'),meta=document.createElement('small')
       row.className='mcp-client'
       head.className='mcp-client-head'
       title.textContent=dev.label||'Android'
       badge.className='p-badge '+(dev.active?'p-state-active':'p-state-unknown')
       badge.innerHTML='<i class="dot"></i>'+(dev.active?'Vinculado':'Revocado')
       head.append(title,badge)
       const seen=formatStamp(dev.last_seen_at)||'Sin actividad'
       const renewed=formatStamp(dev.last_renewed_at)||'Inicial'
       meta.className='mcp-client-meta'
       meta.textContent=`Última actividad · ${seen}   /   Renovado · ${renewed}   /   Clave #${dev.key_fingerprint_short||'—'}`
       info.append(head,meta);row.append(info)
       if(dev.active){
         const btn=document.createElement('button')
         btn.type='button';btn.className='btn';btn.textContent='Revocar'
         btn.onclick=async()=>{
           const ok=await confirmAction({
             title:'¿Revocar este celular?',
             text:`${dev.label||'El celular'} perderá el acceso y no podrá renovar su sesión. Los demás dispositivos y tu web seguirán activos.`,
             confirmText:'Revocar celular',
             cancelText:'Cancelar',
             tone:'danger',
           })
           if(!ok||!visible())return
           btn.disabled=true
           try{
             const rev=await rpc('device_revoke',{device_id:dev.id,reason:'panel_revoke'})
             if(!rev?.revoked)throw Error('El servidor no confirmó la revocación del celular.')
             if(devNotice)devNotice.textContent=''
             announce('Celular revocado. Su acceso y renovaciones quedaron bloqueados.','success')
             await listDevices()
           }catch(e){
             if(devNotice)devNotice.textContent=e.message
             announce(e.message||'No se pudo revocar el celular.','error')
           }finally{btn.disabled=false}
         }
         row.append(btn)
       }
       box.append(row)
     }
   }catch(e){
     if(devNotice)devNotice.textContent='La lista de celulares estará disponible cuando se publique la migración del servidor.'
   }
 }
 listDevices()
}
