import { autoUiState } from './automations-views.js?v=3'
import { notifUiState } from './notifications-views.js?v=2'
import { apiRequest } from './orchestrator-store.js?v=20'

export function wireAutomationsAndNotifications({ render, mutateCloud, announce, confirmAction, refreshCloud }) {
  // --- Checkboxes & filter inputs ---
  document.addEventListener('change', event => {
    const el = event.target
    if (el.matches('[data-auto-select]')) {
      const id = el.dataset.autoSelect
      if (el.checked) autoUiState.selectedIds.add(id)
      else autoUiState.selectedIds.delete(id)
      render()
    } else if (el.matches('[data-notif-select]')) {
      const id = el.dataset.notifSelect
      if (el.checked) notifUiState.selectedIds.add(id)
      else notifUiState.selectedIds.delete(id)
      render()
    } else if (el.id === 'notif-cat') {
      notifUiState.category = el.value
      render()
    } else if (el.id === 'notif-prio') {
      notifUiState.priority = el.value
      render()
    } else if (el.id === 'notif-source') {
      notifUiState.source = el.value
      render()
    } else if (el.id === 'notif-date') {
      notifUiState.date = el.value
      render()
    } else if (el.id === 'notif-unread') {
      notifUiState.unreadOnly = el.checked
      render()
    } else if (el.closest('#auto-builder-form') && el.name === 'trigger_event') {
      const box = document.querySelector('#auto-builder-form .action-checks')
      if (box) {
        const MAP = {
          'project.created': [['create_onboarding_memory', 'Crear memoria inicial solo si falta'], ['notify_panel', 'Crear aviso sin duplicar la sincronización']],
          'task.due_soon': [['suggest_free_slot', 'Sugerir bloque libre (sin crear cita)'], ['notify_panel', 'Crear aviso']],
          'project.inactive': [['suggest_next_step', 'Añadir recomendación de siguiente paso'], ['notify_panel', 'Crear aviso']],
          'schedule.pending_projects': [['count_active_projects', 'Contar proyectos activos o por revisar'], ['notify_panel', 'Crear aviso']],
          'schedule.unfinished_tasks': [['count_open_tasks', 'Contar tareas abiertas'], ['notify_panel', 'Crear aviso']],
          'schedule.summary_daily': [['daily_counts_summary', 'Resumir tareas y proyectos'], ['notify_panel', 'Crear aviso']],
          'delegation.completed': [['notify_panel', 'Crear aviso cuando entregue la IA']],
          'web_watch.check': [['dispatch_web_watch', 'Comprobar vigilancia web vinculada']],
        }
        const opts = MAP[el.value] || []
        box.innerHTML = opts.map(([k, lbl]) => `<label class="inline-chk"><input type="checkbox" name="actions" value="${k}" checked>${lbl}</label>`).join('')
      }
    }
  })

  let qTimer = null
  document.addEventListener('input', event => {
    const el = event.target
    if (el.id === 'notif-search') {
      notifUiState.q = el.value
      clearTimeout(qTimer)
      qTimer = setTimeout(() => {
        const pos = el.selectionStart
        render()
        const ref = document.getElementById('notif-search')
        if (ref) { ref.focus(); try { ref.setSelectionRange(pos, pos) } catch { /* ignore */ } }
      }, 120)
    } else if (el.id === 'auto-nl-input') {
      autoUiState.nlText = el.value
    }
  })

  // --- Click actions ---
  document.addEventListener('click', async event => {
    const autoBtn = event.target.closest('[data-auto-act]')
    if (autoBtn) {
      const act = autoBtn.dataset.autoAct
      const id = autoBtn.dataset.id
      if (act === 'tab') { autoUiState.tab = autoBtn.dataset.tab; render(); return }
      if (act === 'subview') { autoUiState.subView = autoBtn.dataset.sub; autoUiState.selectedIds.clear(); render(); return }
      if (act === 'hist-filter') { autoUiState.historyFilter = autoBtn.dataset.filter; render(); return }
      if (act === 'open-builder') { autoUiState.builderOpen = true; autoUiState.editingId = null; render(); return }
      if (act === 'close-builder') { autoUiState.builderOpen = false; autoUiState.editingId = null; render(); return }
      if (act === 'edit') { autoUiState.builderOpen = true; autoUiState.editingId = id; render(); return }
      if (act === 'history') { autoUiState.tab = 'history'; autoUiState.historyFilter = 'all'; render(); return }
      if (act === 'clear-nl') { autoUiState.nlProposal = null; render(); return }
      if (act === 'clear-sel') { autoUiState.selectedIds.clear(); render(); return }

      if (act === 'confirm-nl-create' && autoUiState.nlProposal?.draft) {
        const d = autoUiState.nlProposal.draft
        autoUiState.nlProposal = null
        autoUiState.nlText = ''
        await mutateCloud('/automations', {
          method: 'POST',
          body: d,
          summary: `Crear automatización ${d.name}`,
          successMsg: 'Automatización creada en Supabase.',
        })
        return
      }
      if (act === 'duplicate') {
        await mutateCloud('/automations', { method: 'POST', body: { duplicate_from: id }, summary: 'Duplicar automatización', successMsg: 'Copia creada en pausa.' })
        return
      }
      if (act === 'pause' || act === 'reactivate' || act === 'restore') {
        await mutateCloud('/automations', {
          method: 'PATCH',
          body: { id, action: act },
          summary: `${act} automatización`,
          successMsg: act === 'pause' ? 'Automatización pausada.' : act === 'restore' ? 'Automatización restaurada (en pausa).' : 'Automatización reactivada.',
        })
        return
      }
      if (act === 'trash') {
        const ok = await confirmAction({
          title: '¿Mover a la papelera?',
          text: 'Podrás restaurarla durante 30 días. Los procesos del sistema no se ven afectados.',
          confirmText: 'Mover a papelera',
          tone: 'warning',
        })
        if (!ok) return
        autoUiState.selectedIds.delete(id)
        await mutateCloud('/automations', { method: 'DELETE', body: { id }, summary: 'Mover automatización a papelera', successMsg: 'Automatización enviada a la papelera.' })
        return
      }
      if (act === 'hard-delete') {
        const ok = await confirmAction({
          title: '¿Eliminar definitivamente?',
          text: 'Esta acción no se puede deshacer.',
          confirmText: 'Eliminar definitivamente',
          tone: 'danger',
        })
        if (!ok) return
        autoUiState.selectedIds.delete(id)
        await mutateCloud('/automations', { method: 'DELETE', body: { id, hard: true, confirm: true }, summary: 'Borrado definitivo automatización', successMsg: 'Automatización eliminada definitivamente.' })
        return
      }
      if (act === 'bulk-pause' || act === 'bulk-reactivate' || act === 'bulk-restore') {
        const ids = [...autoUiState.selectedIds]
        const action = act.replace('bulk-', '')
        autoUiState.selectedIds.clear()
        await mutateCloud('/automations', { method: 'PATCH', body: { ids, action }, summary: `Acción masiva ${action}`, successMsg: 'Reglas actualizadas.' })
        return
      }
      if (act === 'bulk-trash') {
        const ids = [...autoUiState.selectedIds]
        const ok = await confirmAction({ title: `¿Mover ${ids.length} regla(s) a la papelera?`, text: 'Podrás restaurarlas durante 30 días.', confirmText: 'Mover a papelera', tone: 'warning' })
        if (!ok) return
        autoUiState.selectedIds.clear()
        await mutateCloud('/automations', { method: 'DELETE', body: { ids }, summary: 'Papelera masiva automatizaciones', successMsg: 'Reglas enviadas a la papelera.' })
        return
      }
      if (act === 'bulk-hard-delete') {
        const ids = [...autoUiState.selectedIds]
        const ok = await confirmAction({ title: `¿Borrar definitivamente ${ids.length} regla(s)?`, text: 'Esta acción no se puede deshacer.', confirmText: 'Borrar', tone: 'danger' })
        if (!ok) return
        autoUiState.selectedIds.clear()
        await mutateCloud('/automations', { method: 'DELETE', body: { ids, hard: true, confirm: true }, summary: 'Borrado definitivo masivo', successMsg: 'Reglas eliminadas definitivamente.' })
        return
      }
      if (act === 'run-dry' || act === 'run-manual') {
        const mode = act === 'run-manual' ? 'manual' : 'dry_run'
        const res = await apiRequest('/automations/run', { method: 'POST', body: { id, mode } }).catch(err => ({ ok: false, error: err.message }))
        if (res?.ok) {
          announce(`${mode === 'dry_run' ? 'Simulación' : 'Ejecución'}: ${res.summary || 'completada.'}`, 'success')
          await refreshCloud()
        } else {
          announce(res?.error || 'No se pudo ejecutar la regla.', 'error')
        }
        return
      }
      if (act === 'preview-watch') {
        const form = document.getElementById('auto-watch-form')
        if (!form) return
        const fd = new FormData(form)
        const res = await apiRequest('/watches/preview', {
          method: 'POST',
          body: { url: String(fd.get('url') || ''), alias: String(fd.get('alias') || ''), frequency_minutes: Number(fd.get('frequency_minutes') || 360) },
        }).catch(err => ({ ok: false, error: err.message }))
        autoUiState.watchPreview = res?.ok
          ? `URL válida (${res.domain}). Se revisará cada ${res.frequency_minutes} min.${res.watch_worker_ready ? '' : ' Pendiente de secreto cron para ejecución automática.'}`
          : (res?.error || 'Enlace no válido.')
        render()
        return
      }
      if (act === 'run-watch') {
        const res = await apiRequest('/watches/run', { method: 'POST', body: { id } }).catch(err => ({ ok: false, error: err.message }))
        if (res?.ok) {
          announce(`Revisión completada: ${res.items_found ?? 0} elemento(s), ${res.new_count ?? 0} nuevo(s).`, 'success')
          await refreshCloud()
        } else {
          announce(res?.error || 'No se pudo revisar la página.', 'error')
        }
        return
      }
      if (act === 'toggle-watch') {
        await mutateCloud('/watches', { method: 'PATCH', body: { id, enabled: autoBtn.dataset.enabled === '1' }, summary: 'Cambiar vigilancia web', successMsg: 'Vigilancia actualizada.' })
        return
      }
      if (act === 'delete-watch') {
        const ok = await confirmAction({ title: '¿Eliminar vigilancia web?', text: 'Se quitará la vigilancia de la lista.', confirmText: 'Eliminar', tone: 'danger' })
        if (!ok) return
        await mutateCloud('/watches', { method: 'DELETE', body: { id }, summary: 'Eliminar vigilancia web', successMsg: 'Vigilancia eliminada.' })
        return
      }
      if (act === 'delete-source') {
        const ok = await confirmAction({ title: '¿Quitar fuente guardada?', text: 'Solo se quita de tu lista de accesos rápidos.', confirmText: 'Quitar', tone: 'warning' })
        if (!ok) return
        await mutateCloud('/sources', { method: 'DELETE', body: { id }, summary: 'Quitar fuente guardada', successMsg: 'Fuente quitada.' })
        return
      }
      if (act === 'preview-maint') {
        const res = await apiRequest('/maintenance/preview', { method: 'POST', body: {} }).catch(err => ({ ok: false, error: err.message }))
        if (res?.ok) { autoUiState.maintPreview = res; render() }
        else announce(res?.error || 'No se pudo simular el mantenimiento.', 'error')
        return
      }
      return
    }

    const nBtn = event.target.closest('[data-notif-act]')
    if (!nBtn) return
    const act = nBtn.dataset.notifAct
    const id = nBtn.dataset.id
    if (act === 'view') { notifUiState.view = nBtn.dataset.view; notifUiState.selectedIds.clear(); render(); return }
    if (act === 'clear-sel') { notifUiState.selectedIds.clear(); render(); return }
    if (act === 'select-visible') {
      document.querySelectorAll('[data-notif-select]').forEach(cb => notifUiState.selectedIds.add(cb.dataset.notifSelect))
      render()
      return
    }
    if (act === 'read-all') {
      await mutateCloud('/notifications', { method: 'PATCH', body: { action: 'read_all' }, summary: 'Marcar todas leídas', successMsg: 'Todas las notificaciones marcadas como leídas.' })
      return
    }
    if (act === 'empty-read') {
      const ok = await confirmAction({ title: '¿Eliminar notificaciones leídas?', text: 'Se moverán a la papelera durante 30 días. No borra proyectos, tareas ni recuerdos.', confirmText: 'Eliminar leídas', tone: 'warning' })
      if (!ok) return
      await mutateCloud('/notifications', { method: 'PATCH', body: { action: 'empty_read' }, summary: 'Eliminar leídas', successMsg: 'Notificaciones leídas enviadas a la papelera.' })
      return
    }
    if (act === 'empty-inbox') {
      const ok = await confirmAction({ title: '¿Vaciar toda la bandeja?', text: 'Se moverán a la papelera durante 30 días. Tus proyectos, tareas, citas y memorias permanecen intactos.', confirmText: 'Vaciar bandeja', tone: 'danger' })
      if (!ok) return
      await mutateCloud('/notifications', { method: 'PATCH', body: { action: 'empty_inbox', confirm: true }, summary: 'Vaciar bandeja', successMsg: 'Bandeja enviada a la papelera.' })
      return
    }
    if (['read', 'unread', 'archive', 'unarchive', 'trash', 'restore'].includes(act)) {
      if (act === 'trash') {
        const ok = await confirmAction({ title: '¿Eliminar notificación?', text: 'Se moverá a la papelera durante 30 días. No afecta al elemento original.', confirmText: 'Eliminar', tone: 'warning' })
        if (!ok) return
      }
      notifUiState.selectedIds.delete(id)
      await mutateCloud('/notifications', { method: 'PATCH', body: { id, action: act }, summary: `Notificación ${act}`, successMsg: act === 'trash' ? 'Enviada a la papelera.' : act === 'restore' ? 'Notificación restaurada.' : '' })
      return
    }
    if (act === 'hard-delete') {
      const ok = await confirmAction({ title: '¿Eliminar definitivamente?', text: 'Esta acción no se puede deshacer.', confirmText: 'Borrar definitivo', tone: 'danger' })
      if (!ok) return
      notifUiState.selectedIds.delete(id)
      await mutateCloud('/notifications', { method: 'DELETE', body: { id, hard: true, confirm: true }, summary: 'Borrar notificación definitivo', successMsg: 'Notificación eliminada definitivamente.' })
      return
    }
    if (act.startsWith('bulk-')) {
      const sub = act.replace('bulk-', '')
      const ids = [...notifUiState.selectedIds]
      if (ids.length === 0) return
      if (sub === 'trash') {
        const ok = await confirmAction({ title: `¿Eliminar ${ids.length} notificación(es)?`, text: 'Irán a la papelera durante 30 días sin tocar datos originales.', confirmText: 'Eliminar', tone: 'warning' })
        if (!ok) return
      }
      if (sub === 'hard-delete') {
        const ok = await confirmAction({ title: `¿Borrar definitivamente ${ids.length} notificación(es)?`, text: 'Esta acción no se puede deshacer.', confirmText: 'Borrar', tone: 'danger' })
        if (!ok) return
        notifUiState.selectedIds.clear()
        await mutateCloud('/notifications', { method: 'DELETE', body: { ids, hard: true, confirm: true }, summary: 'Borrado definitivo masivo', successMsg: 'Eliminadas definitivamente.' })
        return
      }
      notifUiState.selectedIds.clear()
      await mutateCloud('/notifications', { method: 'PATCH', body: { ids, action: sub }, summary: `Acción masiva ${sub}`, successMsg: 'Notificaciones actualizadas.' })
    }
  })

  // --- Form submissions ---
  document.addEventListener('submit', async event => {
    const form = event.target
    if (form.id === 'auto-nl-form') {
      event.preventDefault()
      const fd = new FormData(form)
      const text = String(fd.get('text') || '').trim()
      if (!text) return
      const res = await apiRequest('/automations/parse', { method: 'POST', body: { text } }).catch(err => ({ ok: false, message: err.message }))
      autoUiState.nlProposal = res
      render()
      return
    }
    if (form.id === 'auto-builder-form') {
      event.preventDefault()
      const fd = new FormData(form)
      const id = String(fd.get('id') || '').trim()
      const body = {
        ...(id ? { id } : {}),
        name: String(fd.get('name') || '').trim(),
        description: String(fd.get('description') || '').trim(),
        trigger_event: String(fd.get('trigger_event') || 'task.due_soon'),
        notify_channel: String(fd.get('notify_channel') || 'panel'),
        watch_id: String(fd.get('watch_id') || '').trim() || null,
        actions: fd.getAll('actions').map(String).filter(Boolean),
        enabled: fd.has('enabled'),
        conditions: {
          hours_before: Number(fd.get('hours_before') || 48),
          inactive_days: Number(fd.get('inactive_days') || 14),
          ...(String(fd.get('keyword') || '').trim() ? { keyword: String(fd.get('keyword')).trim() } : {}),
          ...(String(fd.get('agent') || '').trim() ? { agent: String(fd.get('agent')).trim().toLowerCase() } : {}),
        },
        schedule_spec: {
          kind: String(fd.get('sched_kind') || 'interval'),
          minutes: Number(fd.get('sched_minutes') || 60),
          day: String(fd.get('sched_day') || 'monday'),
          time: String(fd.get('sched_time') || '08:00'),
          timezone: 'America/Lima',
        },
      }
      autoUiState.builderOpen = false
      autoUiState.editingId = null
      await mutateCloud('/automations', {
        method: id ? 'PATCH' : 'POST',
        body,
        summary: id ? 'Editar automatización' : 'Crear automatización',
        successMsg: id ? 'Cambios guardados.' : 'Automatización creada.',
      })
      return
    }
    if (form.id === 'auto-watch-form') {
      event.preventDefault()
      const fd = new FormData(form)
      const kws = String(fd.get('keywords') || '').split(',').map(s => s.trim()).filter(Boolean)
      await mutateCloud('/watches', {
        method: 'POST',
        body: {
          url: String(fd.get('url') || ''),
          alias: String(fd.get('alias') || '') || undefined,
          keywords: kws,
          include_current: fd.get('include_current') === '1',
          frequency_minutes: Number(fd.get('frequency_minutes') || 360),
          destination: String(fd.get('destination') || 'panel'),
        },
        summary: 'Crear vigilancia web',
        successMsg: 'Vigilancia guardada (esperando primera lectura).',
      })
      return
    }
    if (form.id === 'auto-source-form') {
      event.preventDefault()
      const fd = new FormData(form)
      await mutateCloud('/sources', {
        method: 'POST',
        body: { alias: String(fd.get('alias') || ''), url: String(fd.get('url') || '') },
        summary: 'Guardar fuente web',
        successMsg: 'Fuente guardada.',
      })
      return
    }
    if (form.id === 'auto-maint-form') {
      event.preventDefault()
      const fd = new FormData(form)
      await mutateCloud('/maintenance', {
        method: 'PATCH',
        body: {
          enabled: fd.has('enabled'),
          notifications_trash_days: Number(fd.get('notifications_trash_days') || 30),
          automation_runs_days: Number(fd.get('automation_runs_days') || 30),
          watch_results_days: Number(fd.get('watch_results_days') || 90),
          temp_audio_immediate: fd.has('temp_audio_immediate'),
        },
        summary: 'Guardar política de limpieza',
        successMsg: 'Política de retención actualizada.',
      })
    }
  })
}
