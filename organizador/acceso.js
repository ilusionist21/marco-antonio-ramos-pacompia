import { SESSION_KEY, getOwnerSession, loginOwnerSession, clearOwnerSession } from './orchestrator-store.js?v=10'
import { confirmAction } from './avisos.js?v=2'
export const mcpUrl='https://hmnqwxtzadmendahyvyf.supabase.co/functions/v1/proyectos-mcp'
const api=mcpUrl.replace('proyectos-mcp','zafiro-acceso')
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
 <p>En tu cliente de IA, añade un servidor MCP remoto con este enlace. Elige autenticación Bearer y usa una clave distinta para cada IA. Si pide una cabecera, usa <strong>Authorization</strong> con el valor <strong>Bearer</strong>, un espacio y la clave. Nunca la pongas en el enlace.</p>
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
 <button class="btn" type="submit">Crear clave MCP</button></form>
 <div id="clientResult" hidden><p>Copia la clave ahora. Solo se muestra una vez.</p><div class="linkrow"><code id="newToken" class="mcpurl"></code><button class="btn" id="copyToken">Copiar clave</button><button class="btn" id="hideToken">Ocultar</button></div></div>
 <p id="clientNotice" role="status"></p><div id="clientList"></div>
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
 function copy(id){return async()=>{try{await navigator.clipboard.writeText($(id).textContent);announce(id==='endpoint'?'Enlace copiado':'Clave copiada','success')}catch{announce('Selecciona y copia el texto manualmente.','warning')}}}
 $('copyUrl').onclick=copy('endpoint');$('copyToken').onclick=copy('newToken')
 $('hideToken').onclick=()=>{$('newToken').textContent='';$('clientResult').hidden=true}
 async function list(){
   const {items}=await rpc('clients')
   if(!visible())return
   const box=$('clientList');box.replaceChildren()
   const syncNames={available_for_query:'Disponible para consulta',context_retrieved:'Contexto recuperado',confirmed:'Confirmado',pending_update:'Pendiente',sent:'Enviado',sync_error:'Error'}
   for(const item of items){
     const row=document.createElement('div'),info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small')
     row.className='mcp-client'
     title.textContent=item.client_name+(item.max_privacy_level==='private'?' · Privado':'')
     const used=item.last_used_at?new Date(item.last_used_at).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'}):'Sin actividad'
     const sync=syncNames[item.sync_status]||item.sync_status||'Sin registro'
     const pending=Number(item.pending_events_count||0)
     const scopes=Array.isArray(item.scopes)?item.scopes.join(', '):''
     meta.textContent=`Última consulta: ${used} · ${sync} · Pendientes: ${pending} · Permisos: ${scopes}`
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
