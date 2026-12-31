(() => {
  'use strict';

  // ---------- Almacenamiento local ----------
  const K = {
    settings: 'gx.settings',
    config: 'gx.config',
    queue: 'gx.queue',     // gastos sin enviar
    historial: 'gx.hist',  // últimos gastos cargados en este celu
    ultimo: 'gx.ultimo',   // última moneda y medio usados
    lista: 'gx.lista'      // última copia de los gastos de la planilla { at, items }
  };
  const LS = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
    },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('No se pudo guardar en el celu'); }
    }
  };

  let settings = Object.assign({ url: '', token: '' }, LS.get(K.settings, {}));
  let config = validarConfig(LS.get(K.config, null)) || window.APP_DEFAULTS;
  let form = {};
  let enviando = false;
  let ultimoError = null;
  let bajandoLista = false;
  let errorLista = null;

  const $ = s => document.querySelector(s);

  // ---------- Utilidades ----------
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function hoy() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Ciudad y moneda sugeridas para una fecha, según el itinerario. */
  function tramo(fecha) {
    if (fecha > window.FIN_VIAJE) return { ciudad: 'Otra', moneda: null };
    let t = null;
    window.ITINERARIO.forEach(s => { if (fecha >= s.desde) t = s; });
    return t || { ciudad: 'Antes del viaje', moneda: null };
  }

  /** Acepta "12,50", "12.50" y "1.234,50". */
  function parseMonto(s) {
    s = String(s || '').trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) {
      s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  function formatoMonto(n, moneda) {
    return n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + moneda;
  }

  function validarConfig(c) {
    if (!c || !Array.isArray(c.medios) || !c.medios.length || !Array.isArray(c.categorias) || !c.categorias.length) return null;
    return c;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('ver');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('ver'), 2500);
  }

  function medioPorNombre(nombre) {
    return config.medios.find(m => m.nombre === nombre);
  }

  // ---------- Formulario ----------
  function resetForm(completo) {
    const ultimo = LS.get(K.ultimo, {});
    const fecha = completo || !form.fecha ? hoy() : form.fecha;
    const t = tramo(fecha);
    const medio = config.medios.some(m => m.nombre === ultimo.medio) ? ultimo.medio : config.medios[0].nombre;

    if (completo || !form.fecha) {
      form = {
        fecha: fecha,
        ciudad: t.ciudad,
        moneda: t.moneda || ultimo.moneda || config.monedas[0],
        medio: medio,
        categoria: null
      };
    } else {
      form.categoria = null;
    }
    $('#monto').value = '';
    $('#concepto').value = '';
    $('#nota').value = '';
    $('#fecha').value = form.fecha;
    render();
  }

  function chips(selector, items, clave, alCambiar) {
    const el = $(selector);
    el.innerHTML = '';
    items.forEach(item => {
      const valor = typeof item === 'string' ? item : item.valor;
      const etiqueta = typeof item === 'string' ? item : item.etiqueta;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (form[clave] === valor ? ' on' : '');
      b.textContent = etiqueta;
      b.addEventListener('click', () => {
        form[clave] = valor;
        if (alCambiar) alCambiar(valor);
        render();
      });
      el.appendChild(b);
    });
  }

  function render() {
    chips('#monedas', config.monedas, 'moneda');
    chips('#categorias', config.categorias.map(c => ({
      valor: c, etiqueta: (window.ICONOS_CATEGORIA[c] || '•') + ' ' + c
    })), 'categoria');
    chips('#medios', config.medios.map(m => m.nombre), 'medio');

    const m = medioPorNombre(form.medio);
    $('#tipo-medio').textContent = m ? 'Tipo: ' + m.tipo : '';

    const sel = $('#ciudad');
    const ciudades = config.ciudades.includes(form.ciudad) ? config.ciudades : config.ciudades.concat([form.ciudad]);
    sel.innerHTML = ciudades.map(c => '<option' + (c === form.ciudad ? ' selected' : '') + '>' + escapar(c) + '</option>').join('');

    $('#resumen-fecha').textContent = form.fecha + ' · ' + form.ciudad;
  }

  function escapar(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function guardar() {
    const monto = parseMonto($('#monto').value);
    if (!(monto > 0)) { toast('Poné un monto válido'); $('#monto').focus(); return; }
    if (!form.categoria) { toast('Elegí una categoría'); return; }

    const gasto = {
      id: uid(),
      creado: new Date().toISOString(),
      fecha: form.fecha,
      ciudad: form.ciudad,
      categoria: form.categoria,
      concepto: $('#concepto').value.trim(),
      monto: monto,
      moneda: form.moneda,
      medio: form.medio,
      nota: $('#nota').value.trim()
    };

    const cola = LS.get(K.queue, []);
    cola.push(gasto);
    LS.set(K.queue, cola);

    const hist = LS.get(K.historial, []);
    hist.unshift(Object.assign({ estado: 'pendiente' }, gasto));
    LS.set(K.historial, hist.slice(0, 200));

    LS.set(K.ultimo, { moneda: form.moneda, medio: form.medio });

    toast('Guardado: ' + formatoMonto(monto, form.moneda));
    resetForm(false);
    renderLista();
    sincronizar();
  }

  // ---------- Envío a la planilla ----------
  async function post(payload) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(settings.url, {
        method: 'POST',
        // text/plain evita el preflight de CORS, que Apps Script no responde.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ token: settings.token }, payload)),
        redirect: 'follow',
        signal: ctrl.signal
      });
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  async function sincronizar() {
    const cola = LS.get(K.queue, []);
    if (enviando || !cola.length || !settings.url || !settings.token || !navigator.onLine) {
      actualizarEstado();
      return;
    }
    enviando = true;
    actualizarEstado();
    let quedan = false;
    let huboEnvio = false;
    try {
      const lote = cola.slice(0, 50);
      const res = await post({ action: 'add', expenses: lote });
      if (!res || !res.ok) throw new Error((res && res.error) || 'error');

      const listos = new Set([].concat(res.saved || [], res.duplicates || []));
      const rechazados = new Set(res.invalid || []);
      const nuevaCola = LS.get(K.queue, []).filter(g => !listos.has(g.id) && !rechazados.has(g.id));
      LS.set(K.queue, nuevaCola);

      const hist = LS.get(K.historial, []);
      hist.forEach(g => {
        if (listos.has(g.id)) g.estado = 'enviado';
        if (rechazados.has(g.id)) g.estado = 'rechazado';
      });
      LS.set(K.historial, hist);

      ultimoError = null;
      huboEnvio = listos.size > 0;
      quedan = nuevaCola.length > 0 && (listos.size + rechazados.size) > 0;
    } catch (e) {
      ultimoError = e.message === 'token' ? 'Token incorrecto' : 'No se pudo enviar';
    } finally {
      enviando = false;
      actualizarEstado();
      renderLista();
    }
    if (quedan) setTimeout(sincronizar, 300);
    else if (huboEnvio) bajarLista();
  }

  function actualizarEstado() {
    const b = $('#estado');
    const n = LS.get(K.queue, []).length;
    b.className = 'estado';
    if (!settings.url || !settings.token) {
      b.textContent = 'Falta configurar'; b.classList.add('error');
    } else if (enviando) {
      b.textContent = 'Enviando…';
    } else if (ultimoError && n) {
      b.textContent = ultimoError + ' · ' + n; b.classList.add('error');
    } else if (n && !navigator.onLine) {
      b.textContent = 'Sin conexión · ' + n + ' pendiente' + (n > 1 ? 's' : ''); b.classList.add('pendiente');
    } else if (n) {
      b.textContent = n + ' pendiente' + (n > 1 ? 's' : ''); b.classList.add('pendiente');
    } else {
      b.textContent = '✓ Todo enviado'; b.classList.add('ok');
    }
  }

  // ---------- Lista de últimos ----------
  /** Baja todos los gastos de la planilla y guarda una copia para usar sin conexión. */
  async function bajarLista() {
    if (bajandoLista || !settings.url || !settings.token || !navigator.onLine) { renderLista(); return; }
    bajandoLista = true;
    renderLista();
    try {
      const res = await post({ action: 'list' });
      if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      if (!Array.isArray(res.items)) throw new Error('accion');
      LS.set(K.lista, { at: Date.now(), items: res.items });
      errorLista = null;
    } catch (e) {
      errorLista = e.message === 'accion'
        ? 'Para ver la planilla, actualizá el Apps Script (ver LEEME).'
        : e.message === 'token' ? 'Token incorrecto.' : 'No se pudo actualizar la lista.';
    } finally {
      bajandoLista = false;
      renderLista();
    }
  }

  /** Minúsculas y sin tildes, para buscar "paris" y encontrar "París". */
  function normalizar(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function textoBusqueda(g) {
    const m = typeof g.monto === 'number' ? g.monto : 0;
    return normalizar([
      g.concepto, g.categoria, g.ciudad, g.medio, g.nota, g.moneda, g.fecha,
      String(m), m.toFixed(2), m.toFixed(2).replace('.', ','), formatoMonto(m, '')
    ].join(' '));
  }

  function horaCorta(ms) {
    const d = new Date(ms);
    const hoyStr = new Date().toDateString();
    const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return d.toDateString() === hoyStr ? 'hoy ' + hora : d.toLocaleDateString('es-AR') + ' ' + hora;
  }

  function itemHtml(g, estado) {
    const icono = window.ICONOS_CATEGORIA[g.categoria] || '•';
    const titulo = g.concepto || g.categoria || 'Gasto';
    const monto = typeof g.monto === 'number' ? formatoMonto(g.monto, g.moneda) : '';
    const detalle = [g.fecha, g.ciudad, g.medio].filter(Boolean).join(' · ');
    const borrar = estado === 'pendiente'
      ? '<button class="borrar" data-id="' + escapar(g.id) + '" type="button">Borrar</button>' : '';
    const badge = estado ? '<div class="badge ' + estado + '">' + estado + '</div>' : '';
    return '<li><div class="info">' +
      '<div class="linea1"><span>' + icono + ' ' + escapar(titulo) + '</span><span>' + escapar(monto) + '</span></div>' +
      '<div class="linea2">' + escapar(detalle) + '</div>' + badge +
      '</div>' + borrar + '</li>';
  }

  /** Pendientes de este celu arriba; después, todos los gastos de la planilla. */
  function renderLista() {
    const q = normalizar($('#buscar').value.trim());
    const copia = LS.get(K.lista, null);
    const planilla = (copia && copia.items) || [];
    const enPlanilla = new Set(planilla.map(g => g.id));

    const pendientes = LS.get(K.queue, []).slice().reverse();
    const rechazados = LS.get(K.historial, []).filter(g => g.estado === 'rechazado' && !enPlanilla.has(g.id)).slice(0, 5);

    const filas = []
      .concat(pendientes.map(g => ({ g: g, estado: 'pendiente' })))
      .concat(rechazados.map(g => ({ g: g, estado: 'rechazado' })))
      .concat(planilla.map(g => ({ g: g, estado: '' })));

    // Cada palabra tiene que aparecer: "arco 36" encuentra el Arco del Triunfo de 36 €.
    const palabras = q.split(/\s+/).filter(Boolean);
    const visibles = palabras.length
      ? filas.filter(f => { const t = textoBusqueda(f.g); return palabras.every(w => t.includes(w)); })
      : filas;

    // Estado de la lista
    let estado;
    if (bajandoLista) estado = 'Actualizando…';
    else if (errorLista) estado = errorLista + (copia ? ' Mostrando la copia de ' + horaCorta(copia.at) + '.' : '');
    else if (copia && !navigator.onLine) estado = 'Sin conexión. Copia de ' + horaCorta(copia.at) + '.';
    else if (copia) estado = 'Planilla actualizada ' + horaCorta(copia.at) + '.';
    else estado = settings.url ? 'Todavía no se bajó la planilla.' : 'Configurá la app en Ajustes para ver la planilla.';
    const cuenta = q
      ? visibles.length + ' resultado' + (visibles.length === 1 ? '' : 's') + '. '
      : planilla.length ? planilla.length + ' gastos. ' : '';
    $('#lista-estado').textContent = cuenta + estado;

    const ul = $('#lista');
    if (!visibles.length) {
      ul.innerHTML = '<li><div class="info">' + (q ? 'No hay gastos que coincidan.' : 'Todavía no hay gastos.') + '</div></li>';
      return;
    }
    // Con muchos gastos, mostrar los primeros 300 alcanza; el buscador encuentra el resto.
    ul.innerHTML = visibles.slice(0, 300).map(f => itemHtml(f.g, f.estado)).join('');
  }

  function borrarPendiente(id) {
    if (!confirm('¿Borrar este gasto? Todavía no se envió a la planilla.')) return;
    LS.set(K.queue, LS.get(K.queue, []).filter(g => g.id !== id));
    LS.set(K.historial, LS.get(K.historial, []).filter(g => g.id !== id));
    renderLista();
    actualizarEstado();
  }

  // ---------- Ajustes ----------
  function renderAjustes() {
    $('#cfg-url').value = settings.url;
    $('#cfg-token').value = settings.token;
  }

  async function cargarListas(silencioso) {
    if (!settings.url || !settings.token) { if (!silencioso) toast('Primero completá URL y token'); return false; }
    try {
      const res = await post({ action: 'config' });
      if (!res || !res.ok) throw new Error((res && res.error) || 'error');
      const c = validarConfig(res.config);
      if (c) {
        config = c;
        LS.set(K.config, c);
        render();
        renderAjustes();
      }
      if (!silencioso) toast('Conectado. Listas actualizadas.');
      ultimoError = null;
      actualizarEstado();
      return true;
    } catch (e) {
      if (!silencioso) toast(e.message === 'token' ? 'Token incorrecto' : 'No se pudo conectar');
      return false;
    }
  }

  async function guardarAjustes() {
    settings.url = $('#cfg-url').value.trim();
    settings.token = $('#cfg-token').value.trim();
    LS.set(K.settings, settings);
    actualizarEstado();
    if (await cargarListas(false)) { await sincronizar(); bajarLista(); }
  }

  async function compartirConfig() {
    if (!settings.url || !settings.token) { toast('Primero configurá este celu'); return; }
    const datos = btoa(unescape(encodeURIComponent(JSON.stringify({ url: settings.url, token: settings.token }))));
    const link = location.origin + location.pathname + '#cfg=' + datos;
    if (navigator.share) {
      try { await navigator.share({ title: 'Gastos Europa 2027', text: 'Abrí este link para configurar la app:', url: link }); return; } catch (e) { /* cancelado */ }
    }
    try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch (e) { prompt('Copiá este link:', link); }
  }

  /** Lee la config del link #cfg=… y borra el hash de la URL. */
  function importarDesdeLink() {
    const m = location.hash.match(/^#cfg=(.+)$/);
    if (!m) return;
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
      if (c.url && c.token) {
        settings.url = c.url;
        settings.token = c.token;
        LS.set(K.settings, settings);
        toast('Configuración importada');
      }
    } catch (e) {
      toast('El link de configuración no es válido');
    }
    window.history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- Navegación ----------
  function mostrar(vista) {
    document.querySelectorAll('.vista').forEach(v => v.classList.toggle('activa', v.id === 'vista-' + vista));
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('activa', b.dataset.vista === vista));
    if (vista === 'ultimos') bajarLista();
    if (vista === 'ajustes') renderAjustes();
    window.scrollTo(0, 0);
  }

  // ---------- Inicio ----------
  function iniciar() {
    importarDesdeLink();

    document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.vista)));
    $('#guardar').addEventListener('click', guardar);
    $('#estado').addEventListener('click', () => { ultimoError = null; sincronizar(); });
    $('#fecha').addEventListener('change', e => {
      if (!e.target.value) return;
      form.fecha = e.target.value;
      const t = tramo(form.fecha);
      form.ciudad = t.ciudad;
      if (t.moneda) form.moneda = t.moneda;
      render();
    });
    $('#ciudad').addEventListener('change', e => { form.ciudad = e.target.value; render(); });
    $('#buscar').addEventListener('input', renderLista);
    $('#lista').addEventListener('click', e => {
      const b = e.target.closest('.borrar');
      if (b) borrarPendiente(b.dataset.id);
    });
    $('#cfg-guardar').addEventListener('click', guardarAjustes);
    $('#cfg-listas').addEventListener('click', () => cargarListas(false));
    $('#cfg-compartir').addEventListener('click', compartirConfig);

    window.addEventListener('online', sincronizar);
    window.addEventListener('offline', actualizarEstado);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
    setInterval(sincronizar, 60000);

    resetForm(true);
    renderLista();
    actualizarEstado();

    if (!settings.url || !settings.token) {
      mostrar('ajustes');
    } else {
      cargarListas(true).then(sincronizar).then(bajarLista);
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  iniciar();
})();
