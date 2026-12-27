// The browser archive is read only. Only items selected in the dialog leave the device.
export function projectFor(repo, catalog) {
  return catalog.find(p => String(p.github_repo_id) === String(repo.id)) ||
    catalog.find(p => (!p.github_repo_id || repo.id < 0) && p.name.toLowerCase() === repo.name.toLowerCase())
}

export function candidates(repos, state) {
  const result = []
  for (const repo of repos) {
    const project = projectFor(repo, state.catalog)
    for (const kind of ['task','note']) {
      for (const item of repo[kind === 'task' ? 'tasks' : 'notes'] || []) {
        const text = item.text.trim()
        const exists = !!project && (kind === 'task'
          ? state.tasks.some(t => t.project_id === project.id && (t.title === text || (text.length>240 && t.description === text)))
          : state.memories.some(m => m.project_id === project.id && m.content === text))
        result.push({kind, text, repo:repo.name, project_id:project?.id, done:kind === 'task' && !!item.done, exists})
      }
    }
  }
  return result
}

export function pickerOptions(catalog, current, esc, empty='Todos los proyectos', personal=true) {
  const opts = [['',empty], ...(personal ? [['personal','Solo personales']] : []),
    ...[...catalog].sort((a,b) => a.name.localeCompare(b.name,'es')).map(p => [p.id,p.name])]
  return opts.map(([id,name])=>`<option value="${esc(id)}" ${current===id?'selected':''}>${esc(name)}</option>`).join('')
}

export function showImport(repos, {state, esc, compact, apiRequest, refreshCloud, closeDialog, announce}) {
  const rows = candidates(repos, state)
  const choices = rows.map((entry, i) => {
    const label = entry.kind === 'task' ? (entry.done?'Tarea completada':'Tarea pendiente') : 'Nota'
    return `<div class="copy-entry"><label><input type="checkbox" value="${i}" ${entry.exists?'disabled':''}>
      <span><small>${esc(entry.repo)} · ${label}${entry.exists?' · Ya guardada':''}</small>${esc(entry.text)}</span></label>
      ${entry.project_id?'':`<select data-destination="${i}" aria-label="Proyecto para ${esc(entry.repo)}">${pickerOptions(state.catalog, '', esc, 'Elige el proyecto de destino', false)}</select>`}</div>`
  }).join('')
  compact('Importar a la nube', `<p>Marca las tareas y notas que quieras conservar en Zafiro. Los originales seguirán en este navegador o en tu archivo.</p>
    <div id="old-items" class="copy-list">${choices || '<p>No hay tareas ni notas para importar.</p>'}</div>
    ${rows.some(r=>!r.exists)?`<div class="copy-actions">
      <label>Visibilidad<select id="copy-level"><option value="confidential">Solo yo</option><option value="private">Mis asistentes con acceso privado</option></select></label>
      <button type="button" class="btn primary" id="copy-chosen" disabled>Importar selección</button>
    </div><p id="copy-result" role="status"></p>`:''}`)
  const list = document.querySelector('#old-items')
  const submit = document.querySelector('#copy-chosen')
  if (!submit) return
  const status = document.querySelector('#copy-result')
  const level = document.querySelector('#copy-level')
  const chosen = () => [...list.querySelectorAll('input:checked:not(:disabled)')]
  let running = false
  const update = () => {
    submit.disabled = running || !chosen().length
    submit.textContent = running ? 'Guardando…' : 'Importar selección' + (chosen().length ? ' ('+chosen().length+')' : '')
  }
  list.addEventListener('change',update)
  submit.onclick = async () => {
    if (running) return
    const jobs = chosen().map(box => {
      const {kind,text,done,project_id} = rows[Number(box.value)]
      const destination = project_id || list.querySelector('[data-destination="'+box.value+'"]')?.value
      return {box, body:{kind,text,done,project_id:destination,privacy:level.value}}
    })
    if (!jobs.length) return
    if (jobs.some(j=>!j.body.project_id)) {
      status.textContent = 'Elige un proyecto para cada elemento marcado.'
      return
    }
    running = true
    level.disabled = true
    list.inert = true
    update()
    let saved = 0, duplicates = 0
    let problem = ''
    for (const {box,body} of jobs) {
      if (!list.isConnected) break
      try {
        const result = await apiRequest('/import-browser', {method:'POST',body})
        if (!['exists','imported'].includes(result.result)) throw Error()
        const duplicate = result.result === 'exists'
        if (duplicate) duplicates++
        else saved++
        box.checked = false
        box.disabled = true
        box.parentElement.querySelector('small').textContent += duplicate?' · Ya guardada':' · Importada'
        status.textContent = (saved+duplicates)+' de '+jobs.length
      } catch (err) {
        problem = err.status === 422 ? 'Revisa si la selección contiene claves o instrucciones sensibles.' : 'No pude confirmar toda la selección. Puedes reintentar sin duplicar.'
        break
      }
    }
    const ok = await refreshCloud()
    const message = 'Importados · '+saved+'   Ya existentes · '+duplicates
    running = false
    list.inert = false
    level.disabled = false
    update()
    if (!list.isConnected) return
    if (problem || !ok) {status.textContent = message+'. '+(problem||'Actualiza la vista para comprobar los cambios.');return}
    closeDialog()
    announce(message,'success')
  }
}
