let PUNTOS_EMBARQUE = [
  'Nieva', 'Imaza', 'Huampami', 'Mamayaque',
  'Kusu', 'Uut', 'Tutumberos', 'Paantam',
  'Shaime', 'Cayambe', 'Chosica', 'San Juan',
  'Puerto Morona', 'Pagki', 'Soqui', 'Yutupis',
  'Wawaim', 'Bashunts', 'Kigkis'
];

const App = {
  usuario: null,
  paginaActual: 'dashboard',
  viajeActual: null,
  tabActual: 'pasajeros',
  editando: null,
  pasajerosActual: [],

  async init() {
    try {
      const loginBtn = document.getElementById('loginBtn');
      if (loginBtn) loginBtn.onclick = () => this.login();
      const loginPass = document.getElementById('loginPass');
      if (loginPass) loginPass.onkeydown = e => {
        if (e.key === 'Enter') this.login();
      };

      window.addEventListener('online', () => this.actualizarEstadoRed());
      window.addEventListener('offline', () => this.actualizarEstadoRed());
      this.actualizarEstadoRed();

      const stored = sessionStorage.getItem('fluvial_user');
      if (stored) {
        try {
          this.usuario = JSON.parse(stored);
        } catch {
          sessionStorage.removeItem('fluvial_user');
          return;
        }
        document.getElementById('loginScreen').classList.add('hidden');
        document.getElementById('app').classList.remove('hidden');
        document.getElementById('userInfo').textContent = this.usuario.nombre;
        this.agregarNavAdmin();
        await this.cargarComunidades();
        await this.cargarDashboard();
        Sincronizador.iniciar();
      }
    } catch (e) {
      console.error('Init error:', e);
    }
  },

  agregarNavAdmin() {
    if (['motorista', 'cobrador', 'llenador'].includes(this.usuario.rol)) return;
    const nav = document.getElementById('bottomNav');
    if (!nav) return;
    if (document.getElementById('adminNav')) return;
    const a = document.createElement('a');
    a.href = 'javascript:void(0)';
    a.onclick = () => this.mostrarAdmin();
    a.dataset.page = 'admin';
    a.id = 'adminNav';
    a.innerHTML = '<span class="icon">&#x2699;</span> Administración';
    nav.appendChild(a);
  },

  async cargarComunidades() {
    try {
      const list = await API.getComunidades();
      if (list && list.length > 0) {
        PUNTOS_EMBARQUE = list.map(c => c.nombre);
      }
    } catch {}
  },

  actualizarEstadoRed() {
    const bar = document.getElementById('offlineBar');
    if (navigator.onLine) {
      bar.classList.add('hidden');
    } else {
      bar.classList.remove('hidden');
    }
  },

  async login() {
    const btn = document.getElementById('loginBtn');
    if (btn) { btn.textContent = 'Ingresando...'; btn.disabled = true; }
    const user = document.getElementById('loginUser').value.trim();
    const pass = document.getElementById('loginPass').value.trim();
    const errorEl = document.getElementById('loginError');
    if (errorEl) errorEl.style.display = 'none';

    if (!user || !pass) {
      if (errorEl) { errorEl.textContent = 'Ingresa usuario y contraseña'; errorEl.style.display = 'block'; }
      if (btn) { btn.textContent = 'Ingresar'; btn.disabled = false; }
      return;
    }

    try {
      const res = await API.login(user, pass);
      this.usuario = res;
      sessionStorage.setItem('fluvial_user', JSON.stringify(res));
      document.getElementById('loginScreen').classList.add('hidden');
      document.getElementById('app').classList.remove('hidden');
      document.getElementById('userInfo').textContent = res.nombre;
      this.agregarNavAdmin();
      await this.cargarComunidades();
      await this.cargarDashboard();
      Sincronizador.iniciar();
    } catch (e) {
      if (btn) { btn.textContent = 'Ingresar'; btn.disabled = false; }
      if (errorEl) { errorEl.textContent = e.message || 'Error al iniciar sesión'; errorEl.style.display = 'block'; }
      else alert(e.message || 'Error al iniciar sesión');
    }
  },

  toggleLoginPassword() {
    const input = document.getElementById('loginPass');
    const button = document.querySelector('.password-toggle');
    if (!input || !button) return;
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    button.classList.toggle('is-visible', !visible);
    button.setAttribute('aria-label', visible ? 'Mostrar clave' : 'Ocultar clave');
  },

  mostrarPagina(pagina) {
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    const pageId = 'page' + pagina.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^[a-z]/, c => c.toUpperCase());
    const el = document.getElementById(pageId);
    if (el) {
      el.classList.remove('hidden');
    } else {
      console.error('Pagina no encontrada:', pageId);
    }
    this.paginaActual = pagina;
    if (pagina === 'dashboard') {
      document.getElementById('pageTitle').textContent = 'Viajes';
    }

    document.querySelectorAll('.bottom-nav a').forEach(a => {
      a.classList.toggle('active', a.dataset.page === pagina);
    });

    const fab = document.getElementById('fabBtn');
    if (fab) {
      fab.classList.toggle('hidden', pagina !== 'viaje' || (pagina === 'viaje' && this.viajeActual && (this.viajeActual.estado === 'finalizado' || this.viajeActual.estado === 'anulado')));
    }

    const back = document.getElementById('backBtn');
    if (back) {
      back.classList.toggle('hidden', pagina === 'dashboard');
    }
  },

  volver() {
    if (this.paginaActual === 'viaje') {
      this.mostrarPagina('dashboard');
      this.cargarDashboard();
    } else {
      this.mostrarPagina('dashboard');
    }
  },

  async cargarDashboard() {
    document.getElementById('dashboardContent').innerHTML = '<div class="loading"><div class="spinner"></div>Cargando...</div>';
    this.mostrarPagina('dashboard');
    document.getElementById('pageTitle').textContent = 'Viajes';

    try {
      let viajes;
      try {
        viajes = await API.getViajes();
        await OfflineDB.cacheViajes(viajes);
      } catch {
        viajes = await OfflineDB.getCachedViajes();
      }

      this.filtroDashboard = 'activos';
      this.renderDashboard(viajes);
    } catch (e) {
      document.getElementById('dashboardContent').innerHTML = `
        <div class="empty-state">
          <div class="icon">&#x26A0;</div>
          <p>Error al cargar. Verifica tu conexión.</p>
          <button class="btn btn-primary" onclick="App.cargarDashboard()">Reintentar</button>
        </div>`;
    }
  },

  renderDashboard(viajes) {
    this._viajes = viajes;
    const filtro = this.filtroDashboard || 'activos';

    const activos = viajes.filter(v => v.estado === 'en_curso' || v.estado === 'programado');
    const realizados = viajes.filter(v => v.estado === 'finalizado');
    const anulados = viajes.filter(v => v.estado === 'anulado');
    const lista = filtro === 'activos' ? activos : filtro === 'realizados' ? realizados : anulados;

    const html = [];

    if (this.usuario.rol !== 'motorista') {
      html.push(`
        <button class="btn btn-primary" onclick="App.mostrarNuevoViaje()">
          + Nuevo Viaje
        </button>
        <div style="height:12px"></div>
      `);
    }

    html.push(`
      <div class="tab-bar" style="margin-bottom:10px">
        <button class="${filtro === 'activos' ? 'active' : ''}" onclick="App.filtrarDashboard('activos')">Activos (${activos.length})</button>
        <button class="${filtro === 'realizados' ? 'active' : ''}" onclick="App.filtrarDashboard('realizados')">Realizados (${realizados.length})</button>
        <button class="${filtro === 'anulados' ? 'active' : ''}" onclick="App.filtrarDashboard('anulados')">Anulados (${anulados.length})</button>
      </div>
    `);

    if (lista.length === 0) {
      html.push(`<div class="empty-state"><div class="icon">📋</div><p>No hay viajes ${filtro === 'activos' ? 'activos' : filtro === 'realizados' ? 'realizados' : 'anulados'}</p></div>`);
    } else {
      lista.forEach(v => {
        html.push(this.viajeCard(v));
      });
    }

    document.getElementById('dashboardContent').innerHTML = html.join('');
  },

  filtrarDashboard(filtro) {
    this.filtroDashboard = filtro;
    this.renderDashboard(this._viajes);
  },

  formatHora(hora) {
    if (!hora) return '';
    const [h, m] = hora.split(':');
    let hh = parseInt(h);
    const ampm = hh >= 12 ? 'PM' : 'AM';
    if (hh > 12) hh -= 12;
    if (hh === 0) hh = 12;
    return `${hh}:${m} ${ampm}`;
  },

  fechaHoyLocal() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  validarProgramacionViaje(fecha, horaSalida) {
    const hoy = this.fechaHoyLocal();
    if (!fecha) return 'Selecciona la fecha';
    if (!horaSalida) return 'Selecciona la hora de salida';
    if (fecha < hoy) return 'No puedes programar un viaje en una fecha pasada';
    if (fecha === hoy) {
      const [h, m] = horaSalida.split(':').map(Number);
      const salida = new Date();
      salida.setHours(h, m, 0, 0);
      if (salida <= new Date()) {
        return 'No puedes programar un viaje en una hora que ya paso';
      }
    }
    return null;
  },

  viajeCard(v) {
    const badge = v.estado === 'en_curso' ? 'badge-warning' : v.estado === 'finalizado' ? 'badge-success' : v.estado === 'anulado' ? 'badge-danger' : 'badge-info';
    const label = v.estado === 'en_curso' ? 'En curso' : v.estado === 'finalizado' ? 'Finalizado' : v.estado === 'anulado' ? 'Anulado' : 'Programado';
    const canDelete = v.estado !== 'finalizado' && v.estado !== 'anulado' && this.usuario && this.usuario.rol !== 'motorista';
    const sentido = v.sentido === 'retorno' ? 'Retorno' : 'Ida';
    return `
      <div class="list-item" onclick="App.abrirViaje(${v.id})">
        <div class="title">${v.ruta || v.origen + ' → ' + v.destino}</div>
        <div class="subtitle">${v.fecha} ${this.formatHora(v.hora_salida)} | ${sentido} | ${v.embarcacion || ''}${v.motorista_nombre ? ' · ' + v.motorista_nombre : ''}</div>
        <div class="subtitle">${v.total_pasajeros || 0} pasajeros · ${v.total_encomiendas || 0} encomiendas</div>
        <div class="badge-row">
          <span class="badge ${badge}">${label}</span>
          ${canDelete ? `<button class="btn btn-danger btn-sm" onclick="event.stopPropagation();App.eliminarViaje(${v.id})">Eliminar</button>` : ''}
        </div>
      </div>`;
  },

  async eliminarViaje(id) {
    if (!confirm('¿Eliminar este viaje?')) return;
    try {
      await API.eliminarViaje(id);
      this.cargarDashboard();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async abrirViaje(id) {
    document.getElementById('viajeContent').innerHTML = '<div class="loading"><div class="spinner"></div>Cargando...</div>';
    this.mostrarPagina('viaje');

    try {
      let viaje;
      try {
        viaje = await API.getViaje(id);
      } catch {
        const cached = await OfflineDB.getCachedViajes();
        viaje = cached.find(v => v.id == id);
      }
      if (!viaje) throw new Error('No encontrado');
      this.viajeActual = viaje;
      document.getElementById('pageTitle').textContent = viaje.ruta || viaje.origen + '→' + viaje.destino;
      this.renderViaje();
    } catch (e) {
      document.getElementById('viajeContent').innerHTML = `
        <div class="empty-state">
          <div class="icon">&#x26A0;</div>
          <p>Error al cargar el viaje</p>
          <button class="btn btn-primary" onclick="App.volver()">Volver</button>
        </div>`;
    }
  },

  renderViaje() {
    const v = this.viajeActual;
    const badge = v.estado === 'en_curso' ? 'badge-warning' : v.estado === 'finalizado' ? 'badge-success' : v.estado === 'anulado' ? 'badge-danger' : 'badge-info';
    const label = v.estado === 'en_curso' ? 'En curso' : v.estado === 'finalizado' ? 'Finalizado' : v.estado === 'anulado' ? 'Anulado' : 'Programado';

    const pesoTotal = (v.resumen ? (parseFloat(v.resumen.pasajeros.peso_total) + parseFloat(v.resumen.encomiendas.peso_total)) : 0);
    const capacidad = parseFloat(v.capacidad_peso);
    const excede = capacidad && pesoTotal > capacidad;
    const disponible = capacidad ? Math.max(0, capacidad - pesoTotal) : 0;

    const puedeCambiarEstado = this.usuario && this.usuario.rol !== 'motorista';
    const btnEstado = v.estado === 'programado'
      ? `<button class="btn btn-primary" onclick="App.cambiarEstadoViaje('en_curso')" style="margin-top:8px">Iniciar viaje</button>
         <button class="btn btn-danger" onclick="App.cambiarEstadoViaje('anulado')" style="margin-top:8px;margin-left:4px">Anular viaje</button>`
      : v.estado === 'en_curso'
        ? `<button class="btn btn-primary" onclick="App.cambiarEstadoViaje('finalizado')" style="margin-top:8px">Finalizar viaje</button>`
        : '';

    const html = `
      <div class="detail-header">
        <h2>${v.ruta || v.origen + ' → ' + v.destino}</h2>
        <div class="meta">
          ${v.fecha} ${this.formatHora(v.hora_salida)} · ${v.embarcacion || ''}
          ${v.motorista_nombre ? `<br><span style="font-size:12px">Conducido por: ${v.motorista_nombre}${v.motorista_licencia ? ' · Lic: ' + v.motorista_licencia : ''}${v.tarjeta_propiedad ? ' · Tjta: ' + v.tarjeta_propiedad : ''}</span>` : ''}
          <span class="badge ${badge}">${label}</span>
        </div>
        ${v.resumen ? `
          <div class="card" style="margin-top:8px">
            <div class="stat"><span class="label">Pasajeros</span><span class="value">${v.resumen.pasajeros.total}</span></div>
            <div class="stat"><span class="label">Peso total pasajeros</span><span class="value">${v.resumen.pasajeros.peso_total || 0} kg</span></div>
            <div class="stat"><span class="label">Ingresos</span><span class="value">S/ ${parseFloat(v.resumen.pasajeros.total_ingresos || 0).toFixed(2)}</span></div>
            <div class="stat"><span class="label">Encomiendas</span><span class="value">${v.resumen.encomiendas.total}</span></div>
            <div class="stat"><span class="label">Peso encomiendas</span><span class="value">${v.resumen.encomiendas.peso_total || 0} kg</span></div>
            ${capacidad ? `<div class="stat"><span class="label">Capacidad embarcación</span><span class="value">${capacidad} kg</span></div>` : ''}
            ${excede
              ? `<div class="stat" style="color:var(--danger);font-weight:700"><span class="label">⚠ EXCESO DE PESO</span><span class="value">${(pesoTotal - capacidad).toFixed(2)} kg sobre el límite</span></div>`
              : (capacidad ? `<div class="stat" style="color:var(--success);font-weight:600"><span class="label">Kg disponibles</span><span class="value">${disponible.toFixed(2)} kg</span></div>` : '')}
          </div>
        ` : ''}
        ${puedeCambiarEstado && btnEstado ? btnEstado : ''}
        <button class="btn btn-secondary" onclick="App.imprimirReporte()" style="margin-top:8px;margin-left:4px">Imprimir reporte</button>
      </div>
      <div class="tab-bar">
        <button class="active" onclick="App.cambiarTab('pasajeros')">Pasajeros</button>
        <button onclick="App.cambiarTab('encomiendas')">Encomiendas</button>
      </div>
      <div id="tabContent"></div>
    `;

    document.getElementById('viajeContent').innerHTML = html;
    this.cambiarTab('pasajeros');
  },

  async cambiarEstadoViaje(estado) {
    const msj = estado === 'en_curso' ? '¿Iniciar este viaje?'
      : estado === 'finalizado' ? '¿Finalizar este viaje? Se guardará como historial.'
      : '¿Anular este viaje? Se descartarán los datos registrados.';
    if (!confirm(msj)) return;
    try {
      await API.actualizarViaje(this.viajeActual.id, { estado });
      this.viajeActual.estado = estado;
      this.renderViaje();
      this.cargarDashboard();
    } catch (e) {
      alert('Error al cambiar estado: ' + e.message);
    }
  },

  async imprimirReporte() {
    const v = this.viajeActual;
    try {
      let pasajeros = await API.getPasajeros(v.id);
      let encomiendas = await API.getEncomiendas(v.id);
      let config = {};
      try { config = await API.getConfig(); } catch {}
      const fullBase = window.location.origin + API.base.replace('/backend/api', '/frontend') + '/';
      const titulo = config.titulo_reporte || '';
      const logoIzq = config.logo_izquierdo ? await this.cargarLogoBase64(fullBase + config.logo_izquierdo) : '';
      const logoDer = config.logo_derecho ? await this.cargarLogoBase64(fullBase + config.logo_derecho) : '';

      const totalPasajeros = pasajeros.length;
      const totalEncomiendas = encomiendas.length;
      const pesoPasajeros = pasajeros.reduce((s, p) => s + parseFloat(p.peso || 0), 0);
      const pesoEncomiendas = encomiendas.reduce((s, e) => s + parseFloat(e.peso || 0), 0);

      const html = `
        <!DOCTYPE html>
        <html>
        <head><meta charset="utf-8"><title>Reporte de viaje</title>
        <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"><\/script>
        <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"><\/script>
        <style>
          * { margin:0; padding:0; box-sizing:border-box; }
          body { font-family:'Segoe UI',Arial,sans-serif; padding:24px; color:#101820; background:#f4f7f8; }
          .sheet { max-width:1120px; margin:0 auto; padding:24px; background:#fff; border:1px solid #c9d5da; box-shadow:0 14px 34px rgba(9,35,45,.12); }
          .header { margin-bottom:18px; padding-bottom:14px; border-bottom:3px solid #0f3443; }
          .logo-row { display:grid; grid-template-columns:180px 1fr 180px; align-items:center; gap:16px; margin-bottom:12px; }
          .logo-row img { max-height:86px; max-width:180px; object-fit:contain; }
          .logo-row .centro { color:#0f3443; font-size:15px; font-weight:800; line-height:1.25; text-align:center; text-transform:uppercase; }
          .doc-title { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; }
          .doc-title + .meta { display:none; }
          h1 { color:#09232d; font-size:24px; font-weight:800; letter-spacing:0; }
          .meta { margin-top:6px; color:#50646d; font-size:12px; font-weight:600; }
          .doc-badge { padding:7px 10px; border:1px solid #b8892f; border-radius:8px; color:#684d16; background:#fff8e8; font-size:11px; font-weight:800; text-transform:uppercase; white-space:nowrap; }
          .resumen { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:8px; margin:14px 0 18px; }
          .resumen-item { min-width:0; padding:10px 8px; border:1px solid #d4e1e5; border-radius:8px; background:#f8fbfc; text-align:center; }
          .resumen-item .num { color:#0f3443; font-size:18px; font-weight:800; line-height:1.1; }
          .resumen-item .label { margin-top:3px; color:#52646c; font-size:10px; font-weight:800; text-transform:uppercase; }
          .section-title { margin:18px 0 8px; padding:7px 10px; border-left:5px solid #0f3443; background:#eef3f5; color:#09232d; font-size:13px; font-weight:800; text-transform:uppercase; }
          table { width:100%; border-collapse:collapse; margin-top:8px; border:1px solid #d4e1e5; }
          th { background:#0f3443; color:#fff; padding:8px 9px; text-align:left; font-size:10px; font-weight:800; text-transform:uppercase; }
          td { padding:7px 9px; border-bottom:1px solid #e3eaed; font-size:12px; vertical-align:top; }
          tr:nth-child(even) td { background:#f8fbfc; }
          .info-table td:first-child { width:180px; color:#52646c; font-weight:800; text-transform:uppercase; font-size:11px; }
          .footer-note { margin-top:24px; padding-top:10px; border-top:1px solid #d4e1e5; color:#71828a; font-size:10px; text-align:center; }
          .signatures { display:grid; grid-template-columns:1fr 1fr 1fr; gap:26px; margin-top:34px; color:#52646c; font-size:11px; text-align:center; }
          .signature-line { border-top:1px solid #52646c; padding-top:6px; font-weight:700; }
          .no-print { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin-top:18px; }
          .no-print button { padding:10px 16px; border:1px solid #0f3443; border-radius:8px; background:#0f3443; color:#fff; font-size:13px; font-weight:800; cursor:pointer; }
          .no-print .secondary { background:#fff; color:#0f3443; }
          .no-print .whatsapp { border-color:#1f8f4d; background:#1f8f4d; }
          @media print { body { padding:0; background:#fff; } .sheet { max-width:none; min-height:100vh; border:0; box-shadow:none; } .no-print { display:none; } }
        </style>
        </head>
        <body>
          <main class="sheet">
          <div class="header">
            <div class="logo-row">
              ${logoIzq ? `<img src="${logoIzq}" alt="Logo izquierdo">` : '<div></div>'}
              ${titulo ? `<div class="centro">${titulo}</div>` : ''}
              ${logoDer ? `<img src="${logoDer}" alt="Logo derecho">` : '<div></div>'}
            </div>
            <div class="doc-title">
              <div>
                <h1>Manifiesto de Pasajeros</h1>
                <div class="meta">${v.fecha} ${this.formatHora(v.hora_salida)} - ${v.embarcacion || ''} - ${v.ruta || v.origen + ' -> ' + v.destino}</div>
              </div>
              <div class="doc-badge">Control de viaje</div>
            </div>
            <div class="meta">${v.fecha} ${this.formatHora(v.hora_salida)} · ${v.embarcacion || ''} · ${v.ruta || v.origen + ' → ' + v.destino}</div>
          </div>
          <div class="resumen">
            <div class="resumen-item"><div class="num">${totalPasajeros}</div><div class="label">Pasajeros</div></div>
            <div class="resumen-item"><div class="num">${pesoPasajeros.toFixed(1)} kg</div><div class="label">Peso pasajeros</div></div>
            <div class="resumen-item"><div class="num">${totalEncomiendas}</div><div class="label">Encomiendas</div></div>
            <div class="resumen-item"><div class="num">${pesoEncomiendas.toFixed(1)} kg</div><div class="label">Peso encomiendas</div></div>
            <div class="resumen-item"><div class="num">${v.capacidad_peso || '—'} kg</div><div class="label">Capacidad</div></div>
          </div>
          <div class="section-title">Embarcación</div>
          <table>
            <tr><td style="font-weight:600;width:160px">Embarcación</td><td>${v.embarcacion || '—'}</td></tr>
            <tr><td style="font-weight:600">Tarjeta de propiedad</td><td>${v.tarjeta_propiedad || '—'}</td></tr>
            <tr><td style="font-weight:600">Capacidad</td><td>${v.capacidad_peso || '—'} kg</td></tr>
          </table>
          ${v.motorista_nombre ? `
          <div class="section-title" style="margin-top:16px">Conductor</div>
          <table>
            <tr><td style="font-weight:600;width:160px">Nombre</td><td>${v.motorista_nombre}</td></tr>
            <tr><td style="font-weight:600">DNI</td><td>${v.motorista_dni || '—'}</td></tr>
            <tr><td style="font-weight:600">Licencia</td><td>${v.motorista_licencia || '—'}</td></tr>
            <tr><td style="font-weight:600">Clase</td><td>${v.motorista_clase || '—'}</td></tr>
          </table>
          ` : ''}
          <div class="section-title">Pasajeros</div>
          <table>
            <thead><tr><th>N°</th><th>Nombre</th><th>DNI</th><th>Ocupación</th><th>Procedencia</th><th>Destino</th><th>Peso</th><th>Pago</th></tr></thead>
            <tbody>
              ${pasajeros.map((p, i) => `<tr><td>${i + 1}</td><td>${p.nombres}</td><td>${p.dni || '—'}</td><td>${p.ocupacion || '—'}</td><td>${p.procedencia || '—'}</td><td>${p.destino}</td><td>${parseFloat(p.peso || 0).toFixed(1)} kg</td><td>${this.formaPagoTexto(p.forma_pago)}</td></tr>`).join('')}
            </tbody>
          </table>
          <div class="section-title" style="margin-top:24px">Encomiendas</div>
          <table>
            <thead><tr><th>N°</th><th>Destinatario</th><th>DNI</th><th>Remitente</th><th>Procedencia</th><th>Destino</th><th>Peso</th></tr></thead>
            <tbody>
              ${encomiendas.map((e, i) => `<tr><td>${i + 1}</td><td>${e.destinatario}</td><td>${e.dni || '—'}</td><td>${e.persona_nombres || '—'}</td><td>${e.procedencia || '—'}</td><td>${e.destino}</td><td>${parseFloat(e.peso || 0).toFixed(1)} kg</td></tr>`).join('')}
            </tbody>
          </table>
          <div class="signatures">
            <div class="signature-line">Registrador</div>
            <div class="signature-line">Motorista</div>
            <div class="signature-line">Control</div>
          </div>
          <p class="footer-note">Reporte generado el ${new Date().toLocaleDateString('es-PE')} a las ${new Date().toLocaleTimeString('es-PE', {hour:'2-digit',minute:'2-digit'})}</p>
          <div class="no-print">
            <button onclick="window.print()">Imprimir</button>
            <button class="secondary" onclick="descargarPdf()">Guardar PDF</button>
            <button class="whatsapp" onclick="compartirWhatsAppPdf()">WhatsApp PDF</button>
          </div>
          </main>
          <script>
            function esperarLibreriasPdf() {
              return new Promise(function(resolve, reject) {
                var intentos = 0;
                var timer = setInterval(function() {
                  intentos++;
                  if (window.html2canvas && window.jspdf && window.jspdf.jsPDF) {
                    clearInterval(timer);
                    resolve();
                    return;
                  }
                  if (intentos > 80) {
                    clearInterval(timer);
                    reject(new Error('No se pudieron cargar las librerias para generar el PDF. Revisa tu conexion a internet.'));
                  }
                }, 100);
              });
            }
            async function obtenerPdf() {
              await esperarLibreriasPdf();
              var sheet = document.querySelector('.sheet');
              var controls = document.querySelector('.no-print');
              if (!sheet) throw new Error('No se encontro la plantilla del reporte');
              if (controls) controls.style.display = 'none';
              await new Promise(function(resolve) { setTimeout(resolve, 120); });
              try {
                var canvas = await html2canvas(sheet, {
                  scale: 2,
                  useCORS: true,
                  backgroundColor: '#ffffff',
                  windowWidth: sheet.scrollWidth,
                  windowHeight: sheet.scrollHeight
                });
                var imgData = canvas.toDataURL('image/jpeg', 0.96);
                var pdf = new jspdf.jsPDF('p', 'mm', 'a4');
                var pageWidth = pdf.internal.pageSize.getWidth();
                var pageHeight = pdf.internal.pageSize.getHeight();
                var margin = 8;
                var imgWidth = pageWidth - margin * 2;
                var imgHeight = canvas.height * imgWidth / canvas.width;
                var position = margin;
                var remaining = imgHeight;
                pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight);
                remaining -= (pageHeight - margin * 2);
                while (remaining > 0) {
                  position = margin - (imgHeight - remaining);
                  pdf.addPage();
                  pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight);
                  remaining -= (pageHeight - margin * 2);
                }
                return pdf.output('blob');
              } finally {
                if (controls) controls.style.display = '';
              }
            }
            async function descargarPdf() {
              var blob = await obtenerPdf();
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = 'manifiesto-viaje-${v.id}.pdf';
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
            }
            async function compartirWhatsAppPdf() {
              try {
                var blob = await obtenerPdf();
                var file = new File([blob], 'manifiesto-viaje-${v.id}.pdf', { type: 'application/pdf' });
                if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
                  await navigator.share({
                    files: [file],
                    title: 'Manifiesto de Pasajeros',
                    text: 'Manifiesto de pasajeros del viaje ${v.ruta || (v.origen + ' -> ' + v.destino)}'
                  });
                  return;
                }
                await descargarPdf();
                alert('PDF generado. Adjuntalo manualmente desde WhatsApp si tu navegador no permite compartir archivos directamente.');
              } catch (e) {
                alert(e.message || 'No se pudo compartir el PDF');
              }
            }
          <\/script>
        </body>
        </html>
      `;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      alert('Error al generar reporte: ' + e.message);
    }
  },

  cambiarTab(tab) {
    this.tabActual = tab;
    document.querySelectorAll('.tab-bar button').forEach((b, i) => {
      b.classList.toggle('active', (i === 0 && tab === 'pasajeros') || (i === 1 && tab === 'encomiendas'));
    });

    if (tab === 'pasajeros') {
      this.cargarPasajeros();
    } else {
      this.cargarEncomiendas();
    }
  },

  async cargarLogoBase64(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return '';
      const blob = await res.blob();
      return new Promise(resolve => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    } catch { return ''; }
  },

  async cargarPasajeros() {
    const el = document.getElementById('tabContent');
    el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

    try {
      let pasajeros;
      try {
        pasajeros = await API.getPasajeros(this.viajeActual.id);
        await OfflineDB.cachePasajeros(this.viajeActual.id, pasajeros);
      } catch {
        pasajeros = await OfflineDB.getCachedPasajeros(this.viajeActual.id);
      }
      this.pasajerosActual = pasajeros || [];

      const readonly = this.viajeActual.estado === 'finalizado' || this.viajeActual.estado === 'anulado';

      if (pasajeros.length === 0) {
        el.innerHTML = `
          ${this.mapaAsientosViajeHtml(readonly)}
          <div class="empty-state">
            <div class="icon">&#x1F6B6;</div>
            <p>No hay pasajeros registrados</p>
          </div>`;
        return;
      }

      let totalPeso = 0;
      let totalPrecio = 0;
      const totalAsientos = this.capacidadAsientosViaje();
      const asientosAsignados = pasajeros.filter(p => p.asiento_numero).length;
      const asientosLibres = totalAsientos ? Math.max(0, totalAsientos - asientosAsignados) : 0;
      const asientosOcupados = ['en_curso', 'finalizado'].includes(this.viajeActual.estado) ? asientosAsignados : 0;
      const asientosReservados = asientosAsignados - asientosOcupados;
      const itemsPorPunto = new Map();
      pasajeros.forEach(p => {
        totalPeso += parseFloat(p.peso || 0);
        totalPrecio += parseFloat(p.precio || 0);
        const estadoAsiento = this.estadoAsientoPasajero(p);
        const asientoBadge = p.asiento_numero
          ? `<span class="seat-status seat-status--${estadoAsiento.clase}">Asiento ${p.asiento_numero} - ${estadoAsiento.texto}</span>`
          : '<span class="seat-status seat-status--none">Sin asiento</span>';
        const embarqueBadge = this.estadoEmbarqueBadgeHtml(p);
        const embarqueAcciones = this.accionesEmbarqueHtml(p, readonly);
        const punto = p.punto_embarque || p.procedencia || 'Sin punto de embarque';
        const item = `
          <div class="list-item">
            <div class="title">${p.nombres} ${p.dni ? '(' + p.dni + ')' : ''}</div>
            <div class="subtitle">${asientoBadge}</div>
            <div class="subtitle">${embarqueBadge}</div>
            <div class="subtitle">Procede: ${p.procedencia || '—'} → Destino: ${p.destino}</div>
            <div class="subtitle">${p.ocupacion ? 'Ocupación: ' + p.ocupacion + ' · ' : ''}Peso: ${p.peso || '—'} kg${p.precio ? ' · S/ ' + parseFloat(p.precio).toFixed(2) : ''}</div>
            ${p.punto_embarque_real ? `<div class="subtitle">Embarque real: ${p.punto_embarque_real}${p.hora_embarque ? ' - ' + p.hora_embarque : ''}</div>` : ''}
            ${embarqueAcciones}
            <div class="subtitle">Forma de pago: ${this.formaPagoTexto(p.forma_pago)}</div>
            <div class="btn-group">
              <button class="btn btn-secondary btn-sm" onclick="App.generarComprobantePasajeroPorId(${p.id})">Comprobante</button>
              ${!readonly ? `
              <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarPasajero(${p.id})">Editar</button>
              <button class="btn btn-danger btn-sm" onclick="App.eliminarPasajero(${p.id})">Eliminar</button>` : ''}
            </div>
          </div>`;
        if (!itemsPorPunto.has(punto)) itemsPorPunto.set(punto, []);
        itemsPorPunto.get(punto).push(item);
      });
      const puntosOrdenados = this.puntosRutaViajeActual();
      const puntosConPasajeros = [
        ...puntosOrdenados.filter(p => itemsPorPunto.has(p)),
        ...Array.from(itemsPorPunto.keys()).filter(p => !puntosOrdenados.includes(p))
      ];
      const items = puntosConPasajeros.map(punto => `
        <div class="section-label" style="margin:14px 0 8px;font-size:13px;font-weight:800;color:var(--text-light);text-transform:uppercase">${punto}</div>
        ${itemsPorPunto.get(punto).join('')}
      `).join('');

      const capacidad = parseFloat(this.viajeActual.capacidad_peso);
      const pesoEncomiendas = this.viajeActual.resumen ? parseFloat(this.viajeActual.resumen.encomiendas.peso_total) : 0;
      const cargado = totalPeso + pesoEncomiendas;
      const disponible = capacidad ? Math.max(0, capacidad - cargado) : 0;

      el.innerHTML = `
        ${this.mapaAsientosViajeHtml(readonly)}
        ${items}`;
    } catch {
      el.innerHTML = '<div class="empty-state"><p>Error al cargar</p></div>';
    }
  },

  estadoEmbarqueBadgeHtml(p) {
    const estado = p.estado_embarque || 'pendiente';
    const labels = {
      pendiente: 'Pendiente de embarque',
      embarcado: 'Embarcado',
      no_presento: 'No se presento',
      bajado: 'Bajado'
    };
    const colors = {
      pendiente: 'var(--warning)',
      embarcado: 'var(--success)',
      no_presento: 'var(--danger)',
      bajado: 'var(--text-light)'
    };
    return `<span style="display:inline-block;padding:4px 8px;border-radius:999px;background:${colors[estado] || 'var(--text-light)'};color:#fff;font-size:12px;font-weight:700">${labels[estado] || estado}</span>`;
  },

  accionesEmbarqueHtml(p, readonly) {
    if (readonly) return '';
    const estado = p.estado_embarque || 'pendiente';
    const botones = [];
    if (estado !== 'embarcado') {
      botones.push(`<button class="btn btn-primary btn-sm" onclick="App.cambiarEstadoEmbarque(${p.id}, 'embarcado', '${(p.punto_embarque || p.procedencia || '').replace(/'/g, "\\'")}')">Embarcar</button>`);
    }
    if (estado !== 'no_presento') {
      botones.push(`<button class="btn btn-secondary btn-sm" onclick="App.cambiarEstadoEmbarque(${p.id}, 'no_presento')">No se presento</button>`);
    }
    if (estado === 'embarcado') {
      botones.push(`<button class="btn btn-secondary btn-sm" onclick="App.cambiarEstadoEmbarque(${p.id}, 'bajado')">Bajar</button>`);
    }
    if (estado !== 'pendiente') {
      botones.push(`<button class="btn btn-outline btn-sm" onclick="App.cambiarEstadoEmbarque(${p.id}, 'pendiente')">Pendiente</button>`);
    }
    return `<div class="btn-group" style="margin-top:8px">${botones.join('')}</div>`;
  },

  async cambiarEstadoEmbarque(id, estado, punto) {
    try {
      const data = { estado_embarque: estado };
      if (estado === 'embarcado') data.punto_embarque_real = punto || null;
      await API.actualizarEstadoEmbarquePasajero(id, data);
      await this.cargarPasajeros();
    } catch (e) {
      alert('Error al actualizar embarque: ' + e.message);
    }
  },

  async mostrarEditarPasajero(id) {
    try {
      let pasajeros = await API.getPasajeros(this.viajeActual.id);
      this.pasajerosActual = pasajeros || [];
      const p = pasajeros.find(x => x.id == id);
      if (!p) { alert('Pasajero no encontrado'); return; }
      this.editando = p;
      this.abrirModal('Editar Pasajero', this.formPasajeroHtml(p));
    } catch {
      alert('Error al cargar datos del pasajero');
    }
  },

  estadoAsientoPasajero(p) {
    if (!p || !p.asiento_numero) return { clave: 'none', clase: 'none', texto: 'Sin asiento' };
    if (this.viajeActual && ['en_curso', 'finalizado'].includes(this.viajeActual.estado)) {
      return { clave: 'occupied', clase: 'occupied', texto: 'Ocupado' };
    }
    return { clave: 'reserved', clase: 'reserved', texto: 'Reservado' };
  },

  capacidadAsientosViaje() {
    const configurados = parseInt(this.viajeActual && this.viajeActual.capacidad_asientos, 10);
    return configurados > 0 ? configurados : 15;
  },

  posicionAsiento(numero) {
    const n = parseInt(numero, 10);
    if (!n || n < 1) return { fila: 0, lado: 'centro', zona: 'centro' };
    if (n <= 3) {
      return { fila: 1, lado: n === 1 ? 'izquierda' : n === 3 ? 'derecha' : 'centro', zona: 'proa' };
    }
    const index = n - 4;
    const fila = 2 + Math.floor(index / 4);
    const pos = index % 4;
    const lado = pos < 2 ? 'izquierda' : 'derecha';
    const zona = fila <= 2 ? 'centro' : fila === 3 ? 'centro' : 'popa';
    return { fila, lado, zona };
  },

  balancePesoHtml() {
    const pasajeros = (this.pasajerosActual || []).filter(p => p.asiento_numero);
    const resumen = {
      izquierda: 0,
      derecha: 0,
      centro: 0,
      proa: 0,
      medio: 0,
      popa: 0
    };

    pasajeros.forEach(p => {
      const peso = parseFloat(p.peso || 0);
      if (!peso) return;
      const pos = this.posicionAsiento(p.asiento_numero);
      if (pos.lado === 'izquierda') resumen.izquierda += peso;
      else if (pos.lado === 'derecha') resumen.derecha += peso;
      else resumen.centro += peso;
      if (pos.zona === 'proa') resumen.proa += peso;
      else if (pos.zona === 'popa') resumen.popa += peso;
      else resumen.medio += peso;
    });

    const diferenciaLados = Math.abs(resumen.izquierda - resumen.derecha);
    const diferenciaProaPopa = Math.abs(resumen.proa - resumen.popa);
    const tienePesos = pasajeros.some(p => parseFloat(p.peso || 0) > 0);
    const estado = !tienePesos
      ? { clase: '', texto: 'Registre pesos para evaluar el balance antes de zarpar.' }
      : diferenciaLados >= 80 || diferenciaProaPopa >= 120
        ? { clase: ' is-warn', texto: 'Revise con el motorista: conviene reubicar pasajeros para balancear la embarcacion.' }
        : { clase: ' is-ok', texto: 'Balance referencial aceptable. Confirmar siempre con el motorista antes de zarpar.' };

    return `
      <div class="balance-panel${estado.clase}">
        <div class="balance-panel__title">Balance referencial por peso</div>
        <div class="balance-grid">
          <span>Izquierda <strong>${resumen.izquierda.toFixed(1)} kg</strong></span>
          <span>Derecha <strong>${resumen.derecha.toFixed(1)} kg</strong></span>
          <span>Proa <strong>${resumen.proa.toFixed(1)} kg</strong></span>
          <span>Centro <strong>${resumen.medio.toFixed(1)} kg</strong></span>
          <span>Popa <strong>${resumen.popa.toFixed(1)} kg</strong></span>
        </div>
        <p>${estado.texto}</p>
      </div>`;
  },

  mapaAsientosViajeHtml(readonly) {
    const total = this.capacidadAsientosViaje();
    const asignados = new Map((this.pasajerosActual || [])
      .filter(p => p.asiento_numero)
      .map(p => [String(p.asiento_numero), this.estadoAsientoPasajero(p)]));
    const reservados = Array.from(asignados.values()).filter(e => e.clave === 'reserved').length;
    const ocupados = Array.from(asignados.values()).filter(e => e.clave === 'occupied').length;
    const libres = Math.max(0, total - asignados.size);
    const seats = Array.from({ length: total }, (_, i) => {
      const n = String(i + 1);
      const asignado = asignados.get(n);
      const pos = this.posicionAsiento(n);
      const estadoClase = asignado ? ` is-${asignado.clave}` : '';
      const disabled = readonly || asignado;
      const ubicacion = `Fila ${pos.fila}, ${pos.lado}, ${pos.zona}`;
      const titulo = asignado ? `${asignado.texto}: asiento ${n} - ${ubicacion}` : `Registrar pasajero en asiento ${n} - ${ubicacion}`;
      return `<button type="button" class="seat-btn${estadoClase}" title="${titulo}" ${disabled ? 'disabled' : ''} onclick="App.mostrarFormPasajero(${n})">${n}</button>`;
    }).join('');

    return `
      <div class="seat-panel seat-panel--boarding">
        <div class="seat-panel__header">
          <strong>Embarcacion fluvial</strong>
          <span>${libres} disponibles - ${reservados} reservados - ${ocupados} ocupados</span>
        </div>
        <div class="boat-layout boat-layout--fluvial">
          <div class="boat-layout__bow">Proa</div>
          <div class="seat-grid">${seats}</div>
          <div class="boat-layout__stern">Motor</div>
        </div>
        <div class="seat-legend">
          <span><i class="seat-dot available"></i>Disponible</span>
          <span><i class="seat-dot reserved"></i>Reservado</span>
          <span><i class="seat-dot occupied"></i>Ocupado</span>
        </div>
      </div>`;
  },

  async cargarEncomiendas() {
    const el = document.getElementById('tabContent');
    el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

    try {
      let encomiendas;
      try {
        encomiendas = await API.getEncomiendas(this.viajeActual.id);
        await OfflineDB.cacheEncomiendas(this.viajeActual.id, encomiendas);
      } catch {
        encomiendas = await OfflineDB.getCachedEncomiendas(this.viajeActual.id);
      }

      const readonly = this.viajeActual.estado === 'finalizado' || this.viajeActual.estado === 'anulado';

      if (encomiendas.length === 0) {
        el.innerHTML = `
          <div class="empty-state">
            <div class="icon">&#x1F4E6;</div>
            <p>No hay encomiendas registradas</p>
            ${!readonly ? `<button class="btn btn-primary" onclick="App.mostrarFormEncomienda()">Registrar encomienda</button>` : ''}
          </div>`;
        return;
      }

      let totalPeso = 0;
      const items = encomiendas.map(e => {
        totalPeso += parseFloat(e.peso || 0);
        const remitente = e.persona_nombres || e.persona_id ? (e.persona_nombres || 'ID:' + e.persona_id) : null;
        return `
          <div class="list-item">
            <div class="title">${e.destinatario} ${e.dni ? '(' + e.dni + ')' : ''}</div>
            ${remitente ? `<div class="subtitle">Remitente: ${remitente}</div>` : ''}
            <div class="subtitle">Procede: ${e.procedencia || '—'} → Destino: ${e.destino}</div>
            <div class="subtitle">${e.descripcion ? e.descripcion + ' · ' : ''}Peso: ${e.peso || '—'} kg</div>
            ${!readonly ? `
            <div class="btn-group">
              <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarEncomienda(${e.id})">Editar</button>
              <button class="btn btn-danger btn-sm" onclick="App.eliminarEncomienda(${e.id})">Eliminar</button>
            </div>` : ''}
          </div>`;
      }).join('');

      const capacidad = parseFloat(this.viajeActual.capacidad_peso);
      const pesoPasajeros = this.viajeActual.resumen ? parseFloat(this.viajeActual.resumen.pasajeros.peso_total) : 0;
      const cargado = totalPeso + pesoPasajeros;
      const disponible = capacidad ? Math.max(0, capacidad - cargado) : 0;

      el.innerHTML = `
        ${!readonly ? `<button class="btn btn-primary" onclick="App.mostrarFormEncomienda()" style="margin-bottom:10px;width:100%">+ Agregar encomienda</button>` : ''}
        <div class="card">
          <div class="stat"><span class="label">Total encomiendas</span><span class="value">${encomiendas.length}</span></div>
          <div class="stat"><span class="label">Peso total</span><span class="value">${totalPeso.toFixed(2)} kg</span></div>
          ${capacidad ? `<div class="stat" style="color:var(--success);font-weight:600"><span class="label">Kg disponibles</span><span class="value">${disponible.toFixed(2)} kg</span></div>` : ''}
        </div>
        ${items}`;
    } catch {
      el.innerHTML = '<div class="empty-state"><p>Error al cargar</p></div>';
    }
  },

  async mostrarEditarEncomienda(id) {
    try {
      let encomiendas = await API.getEncomiendas(this.viajeActual.id);
      const e = encomiendas.find(x => x.id == id);
      if (!e) { alert('Encomienda no encontrada'); return; }
      this.editando = e;
      this.abrirModal('Editar Encomienda', this.formEncomiendaHtml(e));
    } catch {
      alert('Error al cargar datos de la encomienda');
    }
  },

  mostrarFormPasajero(asientoNumero = '') {
    this.editando = null;
    this.abrirModal('Registrar Pasajero', this.formPasajeroHtml({ asiento_numero: asientoNumero || '' }));
    setTimeout(() => {
      const input = document.getElementById('fPasDniBuscar');
      if (input) { input.focus(); input.select(); }
    }, 100);
  },

  comboOptions(selected, puntos = PUNTOS_EMBARQUE, permitirAgregar = true) {
    return puntos.map(p =>
      `<option value="${p}" ${selected === p ? 'selected' : ''}>${p}</option>`
    ).join('') + (permitirAgregar ? `<option value="__add__">+ Agregar nuevo...</option>` : '');
  },

  async onComboChange(select, otroId) {
    if (select.value === '__add__') {
      const nombre = prompt('Nombre de la nueva comunidad:');
      if (nombre && nombre.trim()) {
        try {
          await API.crearComunidad({ nombre: nombre.trim() });
          await this.cargarComunidades();
          select.innerHTML = '<option value="">Seleccionar...</option>' + this.comboOptions(nombre.trim());
          select.value = nombre.trim();
          if (otroId) {
            const otro = document.getElementById(otroId);
            if (otro) {
              const val = otro.value;
              otro.innerHTML = '<option value="">Seleccionar...</option>' + this.comboOptions(val);
              otro.value = val;
            }
          }
        } catch (e) {
          alert('Error al guardar: ' + e.message);
          select.value = '';
        }
      } else {
        select.value = '';
      }
    }
  },

  personaSearchHtml(prefix, data, searchPlaceholder) {
    const editando = this.editando && this.editando.id;
    return `
      <input type="hidden" id="${prefix}PersonaId" value="${data.persona_id || data.personaId || ''}">
      ${!editando ? `
      <div class="search-box" style="display:flex;gap:6px;margin-bottom:12px">
        <input type="text" id="${prefix}DniBuscar" placeholder="${searchPlaceholder || 'Buscar por DNI...'}" style="flex:1" maxlength="8" oninput="this.value=this.value.replace(/[^0-9]/g,'')" onkeydown="if(event.key==='Enter')App.buscarPersonaDni('${prefix}')">
        <button class="btn btn-primary btn-sm" onclick="App.buscarPersonaDni('${prefix}')" style="width:auto;padding:12px 16px">Buscar</button>
      </div>
      <div id="${prefix}PersonaResult" style="font-size:13px;margin-bottom:8px;min-height:20px"></div>
      ` : ''}
      <div id="${prefix}PersonaFields">
        <div class="form-group">
          <label>Nombres completos</label>
          <input type="text" id="${prefix}Nombre" value="${data.nombres || data.persona_nombres || ''}" placeholder="Ej: Juan Pérez">
        </div>
        <div class="form-group">
          <label>DNI</label>
          <input type="text" id="${prefix}Dni" value="${data.dni || data.persona_dni || ''}" placeholder="Número de documento" maxlength="8" oninput="this.value=this.value.replace(/[^0-9]/g,'')" ${!editando ? `onchange="App.buscarDniAutoPersona('${prefix}')"` : ''}>
        </div>
        <div class="form-group">
          <label>Edad</label>
          <input type="number" id="${prefix}Edad" value="${data.edad || data.persona_edad || ''}" min="0" max="120" placeholder="Edad en años" onchange="App.verificarEdadPersona('${prefix}')">
        </div>
        <div id="${prefix}ApoderadoSection" class="hidden" style="padding:10px;background:#fff3cd;border-radius:8px;margin-bottom:12px">
          <p style="font-size:13px;font-weight:600;color:#856404;margin-bottom:8px">Menor de edad - requiere apoderado</p>
          <div class="form-group">
            <label>Nombre del apoderado</label>
            <input type="text" id="${prefix}ApoNombre" value="${data.apoderado_nombre || data.persona_apoderado_nombre || ''}" placeholder="Nombre del padre/madre/apoderado">
          </div>
          <div class="form-group">
            <label>Documento del apoderado</label>
            <input type="text" id="${prefix}ApoDoc" value="${data.apoderado_documento || data.persona_apoderado_documento || ''}" placeholder="DNI o documento del apoderado">
          </div>
        </div>
      </div>
    `;
  },

  verificarEdadPersona(prefix) {
    const edad = parseInt(document.getElementById(prefix + 'Edad').value);
    const section = document.getElementById(prefix + 'ApoderadoSection');
    if (edad && edad < 18) {
      section.classList.remove('hidden');
    } else {
      section.classList.add('hidden');
    }
  },

  async buscarPersonaDni(prefix) {
    const dni = document.getElementById(prefix + 'DniBuscar').value.trim();
    const resultEl = document.getElementById(prefix + 'PersonaResult');
    if (!dni) { resultEl.textContent = 'Ingresa un DNI para buscar'; return; }
    resultEl.innerHTML = '<span style="color:var(--text-light)">Buscando...</span>';
    try {
      const res = await API.buscarPersonaPorDni(dni);
      if (res && res.id) {
        document.getElementById(prefix + 'PersonaId').value = res.id;
        document.getElementById(prefix + 'Nombre').value = res.nombres || '';
        document.getElementById(prefix + 'Dni').value = res.dni || '';
        document.getElementById(prefix + 'Edad').value = res.edad || '';
        if (res.apoderado_nombre) document.getElementById(prefix + 'ApoNombre').value = res.apoderado_nombre;
        if (res.apoderado_documento) document.getElementById(prefix + 'ApoDoc').value = res.apoderado_documento;
        this.verificarEdadPersona(prefix);
        if (prefix === 'fPas' && this.viajeActual) {
          try {
            const pasajeros = await API.getPasajeros(this.viajeActual.id);
            const duplicado = pasajeros.find(p => p.persona_id == res.id || p.dni === res.dni);
            if (duplicado) {
              resultEl.innerHTML = '<span style="color:var(--danger);font-weight:600">⚠ Esta persona YA ESTÁ REGISTRADA como pasajero en este viaje</span>';
              return;
            }
          } catch {}
        }
        let extra = '';
        if (res.licencia || res.clase) extra = ' <span style="color:var(--text-light)">· Motorista</span>';
        resultEl.innerHTML = '<span style="color:var(--success);font-weight:600">✓ Persona encontrada. Datos auto-completados.</span>' + extra;
        document.getElementById(prefix + 'Nombre').focus();
      } else {
        document.getElementById(prefix + 'PersonaId').value = '';
        resultEl.innerHTML = '<span style="color:var(--danger)">No se encontró persona con ese DNI. Completa los datos manualmente.</span>';
      }
    } catch {
      resultEl.innerHTML = '<span style="color:var(--danger)">Error al buscar. Completa los datos manualmente.</span>';
    }
  },

  async buscarDniAutoPersona(prefix) {
    const dni = document.getElementById(prefix + 'Dni').value.trim();
    const resultEl = document.getElementById(prefix + 'PersonaResult');
    if (!dni || dni.length < 5) return;
    try {
      const res = await API.buscarPersonaPorDni(dni);
      if (res && res.id) {
        document.getElementById(prefix + 'PersonaId').value = res.id;
        document.getElementById(prefix + 'Nombre').value = res.nombres || '';
        document.getElementById(prefix + 'Edad').value = res.edad || '';
        if (res.apoderado_nombre) document.getElementById(prefix + 'ApoNombre').value = res.apoderado_nombre;
        if (res.apoderado_documento) document.getElementById(prefix + 'ApoDoc').value = res.apoderado_documento;
        this.verificarEdadPersona(prefix);
        if (resultEl) resultEl.innerHTML = '<span style="color:var(--success);font-weight:600">✓ Datos auto-completados de registro anterior.</span>';
      }
    } catch {}
  },

  async guardarPersonaSiNueva(prefix) {
    const personaId = document.getElementById(prefix + 'PersonaId').value;
    if (personaId) return parseInt(personaId);
    const nombres = document.getElementById(prefix + 'Nombre').value.trim();
    const dni = document.getElementById(prefix + 'Dni').value.trim();
    const edad = document.getElementById(prefix + 'Edad').value || null;
    const apoNombre = document.getElementById(prefix + 'ApoNombre') ? document.getElementById(prefix + 'ApoNombre').value.trim() || null : null;
    const apoDoc = document.getElementById(prefix + 'ApoDoc') ? document.getElementById(prefix + 'ApoDoc').value.trim() || null : null;
    if (!nombres) return null;
    try {
      const res = await API.crearPersona({ nombres, dni, edad, apoderado_nombre: apoNombre, apoderado_documento: apoDoc });
      document.getElementById(prefix + 'PersonaId').value = res.id;
      return res.id;
    } catch (e) {
      console.error('Error al crear persona:', e);
      return null;
    }
  },

  asientoPasajeroHtml(data) {
    const total = this.capacidadAsientosViaje();
    const seleccionado = data.asiento_numero || '';
    if (!total) {
      return `
        <div class="seat-panel">
          <div class="seat-panel__header">
            <strong>Asientos de la embarcación</strong>
            <span>No configurado</span>
          </div>
          <p class="seat-panel__note">Configura el número de asientos en la embarcación para seleccionar y bloquear asientos.</p>
          <input type="hidden" id="fPasAsiento" value="">
        </div>`;
    }
    const asignados = new Map((this.pasajerosActual || [])
      .filter(p => !this.editando || p.id != this.editando.id)
      .filter(p => p.asiento_numero)
      .map(p => [String(p.asiento_numero), this.estadoAsientoPasajero(p)]));
    const reservados = Array.from(asignados.values()).filter(e => e.clave === 'reserved').length;
    const ocupados = Array.from(asignados.values()).filter(e => e.clave === 'occupied').length;
    const libres = Math.max(0, total - asignados.size);
    const seats = Array.from({ length: total }, (_, i) => {
      const n = String(i + 1);
      const asignado = asignados.get(n);
      const activo = String(seleccionado) === n;
      const pos = this.posicionAsiento(n);
      const estadoClase = asignado ? ` is-${asignado.clave}` : '';
      const ubicacion = `Fila ${pos.fila}, ${pos.lado}, ${pos.zona}`;
      const titulo = asignado ? `${asignado.texto}: asiento ${n} - ${ubicacion}` : `Disponible: asiento ${n} - ${ubicacion}`;
      return `<button type="button" class="seat-btn${estadoClase}${activo ? ' is-selected' : ''}" title="${titulo}" ${asignado ? 'disabled' : ''} onclick="App.seleccionarAsientoPasajero(${n})">${n}</button>`;
    }).join('');
    return `
      <div class="seat-panel">
        <div class="seat-panel__header">
          <strong>Seleccione asiento</strong>
          <span>${libres} disponibles - ${reservados} reservados - ${ocupados} ocupados</span>
        </div>
        <div class="boat-layout boat-layout--fluvial">
          <div class="boat-layout__bow">Proa</div>
          <div class="seat-grid">${seats}</div>
          <div class="boat-layout__stern">Motor</div>
        </div>
        <div id="fPasAsientoResumen" class="selected-seat-summary">${seleccionado ? 'Asiento seleccionado: ' + seleccionado : 'Seleccione un asiento disponible'}</div>
        <div class="seat-legend">
          <span><i class="seat-dot available"></i>Disponible</span>
          <span><i class="seat-dot selected"></i>Seleccionado</span>
          <span><i class="seat-dot reserved"></i>Reservado</span>
          <span><i class="seat-dot occupied"></i>Ocupado</span>
        </div>
        <input type="hidden" id="fPasAsiento" value="${seleccionado || ''}">
      </div>`;
  },

  seleccionarAsientoPasajero(numero) {
    const input = document.getElementById('fPasAsiento');
    if (input) input.value = numero;
    document.querySelectorAll('.seat-btn').forEach(btn => btn.classList.remove('is-selected'));
    const btn = Array.from(document.querySelectorAll('.seat-btn')).find(b => b.textContent.trim() === String(numero));
    if (btn && !btn.disabled) btn.classList.add('is-selected');
    const resumen = document.getElementById('fPasAsientoResumen');
    if (resumen) resumen.textContent = 'Asiento seleccionado: ' + numero;
  },

  totalPesoPasajerosSinEditando() {
    return (this.pasajerosActual || [])
      .filter(p => !this.editando || p.id != this.editando.id)
      .reduce((total, p) => total + parseFloat(p.peso || 0), 0);
  },

  sugerenciaPesoPasajeroHtml(pesoValor) {
    const peso = parseFloat(pesoValor || 0);
    const capacidad = parseFloat(this.viajeActual && this.viajeActual.capacidad_peso || 0);
    const pesoActual = this.totalPesoPasajerosSinEditando();
    const pesoEncomiendas = this.viajeActual && this.viajeActual.resumen ? parseFloat(this.viajeActual.resumen.encomiendas.peso_total || 0) : 0;
    const totalEstimado = pesoActual + pesoEncomiendas + (peso || 0);
    const porcentaje = capacidad ? (totalEstimado / capacidad) * 100 : 0;

    let clase = 'info';
    let texto = 'Registra el peso real aproximado. Como referencia operativa, un adulto suele estar entre 50 y 90 kg; si supera 100 kg, revise ubicacion y balance.';

    if (!peso) {
      texto = 'Sugerencia: pese o estime al pasajero antes de embarcar. En unidad fluvial el peso afecta estabilidad, balance y seguridad.';
    } else if (peso < 25) {
      clase = 'warn';
      texto = 'Peso bajo: verifique si es menor de edad y confirme que lleve chaleco salvavidas adecuado.';
    } else if (peso > 120) {
      clase = 'danger';
      texto = 'Peso alto: revise capacidad disponible y distribuya el peso con autorizacion del motorista antes de embarcar.';
    } else if (peso > 100) {
      clase = 'warn';
      texto = 'Precaucion: pasajero sobre 100 kg. Evite concentrar peso en un solo lado o en proa/popa.';
    }

    if (capacidad && porcentaje >= 100) {
      clase = 'danger';
      texto += ` Total estimado: ${totalEstimado.toFixed(1)} kg; supera la capacidad registrada de ${capacidad.toFixed(1)} kg.`;
    } else if (capacidad && porcentaje >= 85) {
      clase = clase === 'danger' ? clase : 'warn';
      texto += ` Total estimado: ${totalEstimado.toFixed(1)} kg (${porcentaje.toFixed(0)}% de capacidad). Revise antes de zarpar.`;
    } else if (capacidad && peso) {
      texto += ` Total estimado: ${totalEstimado.toFixed(1)} kg de ${capacidad.toFixed(1)} kg.`;
    }

    return `<strong>Control de peso:</strong> ${texto}`;
  },

  claseSugerenciaPesoPasajero(pesoValor) {
    const peso = parseFloat(pesoValor || 0);
    const capacidad = parseFloat(this.viajeActual && this.viajeActual.capacidad_peso || 0);
    const pesoEncomiendas = this.viajeActual && this.viajeActual.resumen ? parseFloat(this.viajeActual.resumen.encomiendas.peso_total || 0) : 0;
    const total = this.totalPesoPasajerosSinEditando() + pesoEncomiendas + (peso || 0);
    if ((capacidad && total >= capacidad) || peso > 120) return 'weight-advice is-danger';
    if ((capacidad && total >= capacidad * 0.85) || peso > 100 || (peso > 0 && peso < 25)) return 'weight-advice is-warn';
    return 'weight-advice';
  },

  actualizarSugerenciaPesoPasajero() {
    const input = document.getElementById('fPasPeso');
    const ayuda = document.getElementById('fPasPesoAyuda');
    if (!input || !ayuda) return;
    const html = this.sugerenciaPesoPasajeroHtml(input.value);
    ayuda.innerHTML = html;
    ayuda.className = this.claseSugerenciaPesoPasajero(input.value);
  },

  puntosRutaViajeActual() {
    const v = this.viajeActual || {};
    const paradas = Array.isArray(v.paradas) ? v.paradas.filter(Boolean) : [];
    if (paradas.length > 2) return paradas;
    const puntos = [...PUNTOS_EMBARQUE, v.origen, v.destino].filter(Boolean);
    return [...new Set(puntos)];
  },

  rutaTieneParadasConfiguradas() {
    const v = this.viajeActual || {};
    return Array.isArray(v.paradas) && v.paradas.filter(Boolean).length > 2;
  },

  destinosDisponiblesDesde(procedencia) {
    const puntos = this.puntosRutaViajeActual();
    if (!this.rutaTieneParadasConfiguradas()) {
      return puntos.filter(p => p !== procedencia);
    }
    const idx = puntos.indexOf(procedencia);
    return idx >= 0 ? puntos.slice(idx + 1) : puntos;
  },

  tarifaViaje(origen, destino) {
    const tarifas = (this.viajeActual && this.viajeActual.tarifas) || [];
    const normalizar = v => (v || '').trim().toLowerCase();
    return tarifas.find(t => normalizar(t.origen) === normalizar(origen) && normalizar(t.destino) === normalizar(destino))
      || tarifas.find(t => normalizar(t.origen) === normalizar(destino) && normalizar(t.destino) === normalizar(origen));
  },

  actualizarPrecioPasajero() {
    const origen = document.getElementById('fPasProcedencia');
    const destino = document.getElementById('fPasDestino');
    const precio = document.getElementById('fPasPrecio');
    const aviso = document.getElementById('fPasPrecioAyuda');
    if (!origen || !destino || !precio) return;
    const tarifa = this.tarifaViaje(origen.value, destino.value);
    if (tarifa) {
      precio.value = parseFloat(tarifa.precio).toFixed(2);
      if (aviso) aviso.textContent = 'Precio calculado por tramo configurado.';
    } else if (aviso && origen.value && destino.value) {
      aviso.textContent = 'No hay tarifa configurada para este tramo. Ingresa el precio manualmente.';
    } else if (aviso) {
      aviso.textContent = '';
    }
  },

  actualizarDestinosPasajero() {
    const origen = document.getElementById('fPasProcedencia');
    const destino = document.getElementById('fPasDestino');
    if (!origen || !destino) return;
    const actual = destino.value;
    const destinos = this.destinosDisponiblesDesde(origen.value);
    destino.innerHTML = '<option value="">Seleccionar...</option>' + this.comboOptions(actual, destinos, false);
    if (!destinos.includes(actual)) destino.value = '';
    this.actualizarPrecioPasajero();
  },

  formPasajeroHtml(data) {
    const editando = this.editando && this.editando.id;
    const puntosRuta = this.puntosRutaViajeActual();
    const procedenciaActual = data.procedencia || data.punto_embarque || '';
    const destinosRuta = procedenciaActual ? this.destinosDisponiblesDesde(procedenciaActual) : puntosRuta;
    return `
      ${this.personaSearchHtml('fPas', data, 'Buscar persona por DNI...')}
      ${this.asientoPasajeroHtml(data || {})}
      <div class="form-group">
        <label>Peso (kg) - seguridad fluvial</label>
        <input type="number" id="fPasPeso" value="${data.peso || ''}" step="0.1" min="0" placeholder="Ej: 70" oninput="App.actualizarSugerenciaPesoPasajero()">
        <div id="fPasPesoAyuda" class="${this.claseSugerenciaPesoPasajero(data.peso || '')}">${this.sugerenciaPesoPasajeroHtml(data.peso || '')}</div>
      </div>
      <div class="form-group">
        <label>Ocupación - opcional</label>
        <input type="text" id="fPasOcupacion" value="${data.ocupacion || ''}" placeholder="Ej: Agricultor, docente, comerciante...">
      </div>
      <div class="form-group">
        <label>Donde sube</label>
        <select id="fPasProcedencia" onchange="App.actualizarDestinosPasajero()">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(procedenciaActual, puntosRuta, false)}
        </select>
      </div>
      <div class="form-group">
        <label>Hasta donde viaja</label>
        <select id="fPasDestino" onchange="App.actualizarPrecioPasajero()">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(data.destino, destinosRuta, false)}
        </select>
      </div>
      <div class="form-group">
        <label>Precio (S/) - opcional</label>
        <input type="number" id="fPasPrecio" value="${data.precio || ''}" step="0.5" min="0" placeholder="0.00">
        <div id="fPasPrecioAyuda" style="font-size:12px;color:var(--text-light);margin-top:4px"></div>
      </div>
      <div class="form-group">
        <label>Forma de pago</label>
        <select id="fPasFormaPago">
          <option value="pendiente" ${(data.forma_pago || 'pendiente') === 'pendiente' ? 'selected' : ''}>Pendiente</option>
          <option value="efectivo" ${data.forma_pago === 'efectivo' ? 'selected' : ''}>Efectivo</option>
          <option value="yape" ${data.forma_pago === 'yape' ? 'selected' : ''}>Yape</option>
          <option value="tarjeta" ${data.forma_pago === 'tarjeta' ? 'selected' : ''}>Tarjeta</option>
          <option value="transferencia" ${data.forma_pago === 'transferencia' ? 'selected' : ''}>Transferencia</option>
        </select>
      </div>
      <button class="btn btn-primary" onclick="App.guardarPasajero()">Guardar</button>
    `;
  },

  async guardarPasajero() {
    const persona_id = await this.guardarPersonaSiNueva('fPas');
    const nombres = document.getElementById('fPasNombre').value.trim();
    const dni = document.getElementById('fPasDni').value.trim();

    if (!nombres) { alert('Ingresa el nombre del pasajero'); return; }
    if (!document.getElementById('fPasProcedencia').value) { alert('Selecciona la procedencia'); return; }
    if (!document.getElementById('fPasDestino').value) { alert('Selecciona un destino'); return; }
    if (document.getElementById('fPasProcedencia').value === document.getElementById('fPasDestino').value) {
      alert('La procedencia y el destino no pueden ser iguales');
      return;
    }
    const puntosRuta = this.puntosRutaViajeActual();
    const idxProcedencia = puntosRuta.indexOf(document.getElementById('fPasProcedencia').value);
    const idxDestino = puntosRuta.indexOf(document.getElementById('fPasDestino').value);
    if (this.rutaTieneParadasConfiguradas() && idxProcedencia >= 0 && idxDestino >= 0 && idxProcedencia >= idxDestino) {
      alert('El destino debe estar despues de la procedencia en la ruta');
      return;
    }
    const asiento = document.getElementById('fPasAsiento') ? document.getElementById('fPasAsiento').value : '';
    if (this.capacidadAsientosViaje() > 0 && !asiento) {
      alert('Selecciona un asiento disponible');
      return;
    }

    const data = {
      viaje_id: this.viajeActual.id,
      persona_id,
      nombres,
      dni,
      edad: document.getElementById('fPasEdad').value || null,
      apoderado_nombre: document.getElementById('fPasApoNombre') ? document.getElementById('fPasApoNombre').value.trim() || null : null,
      apoderado_documento: document.getElementById('fPasApoDoc') ? document.getElementById('fPasApoDoc').value.trim() || null : null,
      ocupacion: document.getElementById('fPasOcupacion').value.trim() || null,
      peso: document.getElementById('fPasPeso').value || null,
      precio: document.getElementById('fPasPrecio').value || null,
      forma_pago: document.getElementById('fPasFormaPago').value || 'pendiente',
      procedencia: document.getElementById('fPasProcedencia').value,
      destino: document.getElementById('fPasDestino').value,
      punto_embarque: document.getElementById('fPasProcedencia').value,
      asiento_numero: asiento || null,
      registrado_por: this.usuario.id
    };

    try {
      let res;
      if (this.editando && this.editando.id) {
        if (navigator.onLine) {
          res = await API.request('PUT', '/pasajeros.php?id=' + this.editando.id, data);
        }
      } else {
        if (navigator.onLine) {
          res = await API.crearPasajero(data);
        } else {
          await OfflineDB.guardarPendiente('pasajeros', 'insert', data, 'local_' + Date.now());
        }
      }
      this.cerrarModal();
      this.cargarPasajeros();
      Sincronizador.iniciar();
      if (res && res.id) {
        setTimeout(() => this.generarComprobantePasajero(res), 500);
      }
      if (res && res.advertencia) {
        setTimeout(() => alert(res.advertencia), 300);
      }
    } catch (e) {
      await OfflineDB.guardarPendiente('pasajeros', 'insert', data, 'local_' + Date.now());
      this.cerrarModal();
      this.cargarPasajeros();
    }
  },

  escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  },

  formaPagoTexto(forma) {
    return {
      efectivo: 'Efectivo',
      yape: 'Yape',
      tarjeta: 'Tarjeta',
      transferencia: 'Transferencia',
      pendiente: 'Pendiente'
    }[forma || 'pendiente'] || 'Pendiente';
  },

  generarComprobantePasajero(p) {
    const v = this.viajeActual || {};
    const w = window.open('', '_blank', 'width=420,height=720');
    if (!w) {
      alert('No se pudo abrir el ticket. Permite ventanas emergentes para imprimir.');
      return;
    }

    const esc = value => this.escapeHtml(value);
    const show = value => esc(value || '-');
    const now = new Date();
    const fechaEmision = now.toLocaleString('es-PE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const fechaRegistro = p.created_at
      ? new Date(String(p.created_at).replace(' ', 'T')).toLocaleString('es-PE', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        })
      : fechaEmision;
    const codigo = 'PAS-' + String(p.id || Date.now()).padStart(6, '0');
    const ruta = v.ruta || [v.origen, v.destino].filter(Boolean).join(' -> ') || 'Ruta no especificada';
    const horaSalida = v.hora_salida ? this.formatHora(v.hora_salida) : '-';
    const monto = Number.parseFloat(p.precio || 0);
    const peso = Number.parseFloat(p.peso || 0);
    const formaPago = this.formaPagoTexto(p.forma_pago);
    const edad = p.edad || p.persona_edad || '';
    const apoderado = p.apoderado_nombre || p.persona_apoderado_nombre || '';
    const apoderadoDoc = p.apoderado_documento || p.persona_apoderado_documento || '';
    const operador = this.usuario ? this.usuario.nombre : (p.registrado_por_nombre || '-');
    const title = 'Ticket pasajero ' + codigo;

    const row = (label, value) => value !== null && value !== undefined && value !== ''
      ? `<div class="row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`
      : '';
    const moneyRow = monto > 0 && p.forma_pago !== 'pendiente'
      ? `<div class="total"><span>TOTAL PAGADO</span><strong>S/ ${monto.toFixed(2)}</strong></div>`
      : `<div class="total pending"><span>IMPORTE</span><strong>POR COBRAR</strong></div>`;

    w.document.write(`
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #f2f2f2; color: #000; }
  body { font-family: "Courier New", Courier, monospace; font-size: 11px; line-height: 1.25; }
  .ticket { width: 80mm; min-height: 100vh; margin: 0 auto; padding: 4mm 4mm 7mm; background: #fff; }
  .center { text-align: center; }
  .brand { margin: 0; font-size: 15px; line-height: 1.1; font-weight: 800; text-transform: uppercase; letter-spacing: 0; }
  .subtitle { margin: 2px 0 0; font-size: 10px; text-transform: uppercase; }
  .doc-type { margin: 6px 0 4px; padding: 4px 0; border: 1px solid #000; font-size: 12px; font-weight: 800; text-align: center; text-transform: uppercase; }
  .code { font-size: 13px; font-weight: 800; }
  .muted { color: #333; font-size: 10px; }
  .line { margin: 6px 0; border-top: 1px dashed #000; }
  .section-title { margin: 6px 0 4px; font-weight: 800; text-align: center; text-transform: uppercase; }
  .row { display: grid; grid-template-columns: 25mm 1fr; gap: 2mm; padding: 1.2mm 0; border-bottom: 1px dotted #bbb; }
  .row span { font-weight: 700; text-transform: uppercase; }
  .row strong { font-weight: 400; text-align: right; overflow-wrap: anywhere; }
  .passenger { margin: 4px 0 2px; font-size: 13px; font-weight: 800; text-align: center; text-transform: uppercase; overflow-wrap: anywhere; }
  .route { margin: 4px 0; padding: 3px 2px; border-top: 1px solid #000; border-bottom: 1px solid #000; font-size: 12px; font-weight: 800; text-align: center; text-transform: uppercase; overflow-wrap: anywhere; }
  .total { display: flex; align-items: center; justify-content: space-between; gap: 4mm; margin: 7px 0 5px; padding: 5px 0; border-top: 2px solid #000; border-bottom: 2px solid #000; font-size: 14px; font-weight: 800; }
  .total strong { font-size: 17px; white-space: nowrap; }
  .pending strong { font-size: 13px; }
  .notice { margin-top: 6px; font-size: 9px; text-align: justify; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; margin-top: 9mm; font-size: 9px; text-align: center; }
  .signature-line { border-top: 1px solid #000; padding-top: 2mm; }
  .footer { margin-top: 6px; padding-top: 5px; border-top: 1px dashed #000; text-align: center; font-size: 9px; }
  .actions { position: sticky; bottom: 0; display: flex; gap: 8px; justify-content: center; width: 80mm; margin: 8px auto 0; padding: 8px; background: #fff; border-top: 1px solid #ddd; }
  .actions button { border: 1px solid #111; background: #111; color: #fff; padding: 8px 12px; font: 700 12px Arial, sans-serif; cursor: pointer; }
  .actions button.secondary { background: #fff; color: #111; }
  @media print {
    html, body { width: 80mm; background: #fff; }
    .ticket { width: 80mm; min-height: 0; margin: 0; padding: 4mm 4mm 7mm; }
    .actions { display: none; }
  }
</style>
</head>
<body>
  <main class="ticket">
    <header class="center">
      <h1 class="brand">Transporte Fluvial Cenepa</h1>
      <p class="subtitle">Registro de pasajeros y encomiendas</p>
      <p class="muted">Servicio de transporte fluvial</p>
    </header>

    <div class="doc-type">Ticket de Pasajero</div>
    <div class="center">
      <div class="code">${esc(codigo)}</div>
      <div class="muted">Emitido: ${esc(fechaEmision)}</div>
    </div>

    <div class="line"></div>
    <div class="section-title">Datos del pasajero</div>
    <div class="passenger">${show(p.nombres || p.persona_nombres)}</div>
    ${row('DNI/Doc.', p.dni || p.persona_dni)}
    ${row('Asiento', p.asiento_numero)}
    ${row('Edad', edad ? edad + ' años' : '')}
    ${row('Ocupación', p.ocupacion)}
    ${row('Peso', peso > 0 ? peso.toFixed(1) + ' kg' : '')}
    ${row('Apoderado', apoderado)}
    ${row('Doc. apod.', apoderadoDoc)}

    <div class="line"></div>
    <div class="section-title">Itinerario</div>
    <div class="route">${esc(ruta)}</div>
    ${row('Procedencia', p.procedencia)}
    ${row('Destino', p.destino)}
    ${row('Embarque', p.punto_embarque)}
    ${row('Fecha viaje', v.fecha)}
    ${row('Hora salida', horaSalida)}

    <div class="line"></div>
    <div class="section-title">Embarcación</div>
    ${row('Unidad', v.embarcacion)}
    ${row('T. propiedad', v.tarjeta_propiedad)}
    ${row('Motorista', v.motorista_nombre)}
    ${row('Licencia', v.motorista_licencia)}
    ${row('Clase', v.motorista_clase)}

    ${moneyRow}
    ${row('Forma pago', formaPago)}

    <div class="section-title">Control</div>
    ${row('Registro', fechaRegistro)}
    ${row('Operador', operador)}
    ${row('Viaje ID', v.id ? String(v.id).padStart(6, '0') : '')}
    ${row('Pasajero ID', p.id ? String(p.id).padStart(6, '0') : '')}

    <p class="notice">Conserve este ticket. Es personal, intransferible y válido para el abordaje en el viaje indicado. Preséntelo al personal autorizado antes de embarcar.</p>

    <div class="signatures">
      <div class="signature-line">Pasajero</div>
      <div class="signature-line">Control</div>
    </div>

    <footer class="footer">
      <div>Gracias por viajar con nosotros</div>
      <div>${esc(codigo)} · ${esc(fechaEmision)}</div>
    </footer>
  </main>
  <div class="actions">
    <button onclick="window.print()">Imprimir</button>
    <button class="secondary" onclick="window.close()">Cerrar</button>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},450)};<\/script>
</body>
</html>`);
    w.document.close();
  },
  async generarComprobantePasajeroPorId(id) {
    try {
      const pasajeros = await API.getPasajeros(this.viajeActual.id);
      const p = pasajeros.find(x => x.id == id);
      if (p) this.generarComprobantePasajero(p);
    } catch {}
  },

  async eliminarPasajero(id) {
    if (!confirm('¿Eliminar este pasajero?')) return;
    try {
      await API.eliminarPasajero(id);
      this.cargarPasajeros();
    } catch (e) {
      alert('Error al eliminar');
    }
  },

  mostrarFormEncomienda() {
    this.editando = null;
    this.abrirModal('Registrar Encomienda', this.formEncomiendaHtml(''));
    setTimeout(() => {
      const input = document.getElementById('fEncDniBuscar');
      if (input) { input.focus(); input.select(); }
    }, 100);
  },

  formEncomiendaHtml(data) {
    const editando = this.editando && this.editando.id;
    return `
      <p style="font-size:13px;font-weight:600;color:var(--text-light);margin-bottom:8px">DATOS DEL REMITENTE (quien envía)</p>
      ${this.personaSearchHtml('fEnc', data, 'Buscar remitente por DNI...')}
      <hr style="margin:12px 0;border:none;border-top:1px solid var(--border-color)">
      <p style="font-size:13px;font-weight:600;color:var(--text-light);margin-bottom:8px">DATOS DE LA ENCOMienda</p>
      ${!editando ? `
      <div class="search-box" style="display:flex;gap:6px;margin-bottom:12px">
        <input type="text" id="fEncDestinatarioBuscar" placeholder="Buscar por destinatario..." style="flex:1" onkeydown="if(event.key==='Enter')App.buscarEncomiendaDestinatario()">
        <button class="btn btn-primary btn-sm" onclick="App.buscarEncomiendaDestinatario()" style="width:auto;padding:12px 16px">Buscar</button>
      </div>
      <div id="fEncDestinatarioResult" style="font-size:13px;margin-bottom:8px;min-height:20px"></div>
      ` : ''}
      <div class="form-group">
        <label>Nombre del destinatario</label>
        <input type="text" id="fEncDestinatario" value="${data.destinatario || ''}" placeholder="Ej: María López" ${!editando ? `onchange="App.buscarDestinatarioAuto()"` : ''}>
      </div>
      <div class="form-group">
        <label>DNI del destinatario</label>
        <input type="text" id="fEncDni" value="${data.dni || ''}" placeholder="Número de documento" maxlength="8" oninput="this.value=this.value.replace(/[^0-9]/g,'')">
      </div>
      <div class="form-group">
        <label>Procedencia</label>
        <select id="fEncProcedencia" onchange="App.onComboChange(this, 'fEncDestino')">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(data.procedencia)}
        </select>
      </div>
      <div class="form-group">
        <label>Destino</label>
        <select id="fEncDestino" onchange="App.onComboChange(this, 'fEncProcedencia')">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(data.destino)}
        </select>
      </div>
      <div class="form-group">
        <label>Peso (kg) - opcional</label>
        <input type="number" id="fEncPeso" value="${data.peso || ''}" step="0.1" placeholder="0.0">
      </div>
      <div class="form-group">
        <label>Descripción (opcional)</label>
        <input type="text" id="fEncDesc" value="${data.descripcion || ''}" placeholder="Ej: Ropa, comida...">
      </div>
      <button class="btn btn-primary" onclick="App.guardarEncomienda()">Guardar</button>
    `;
  },

  async buscarEncomiendaDestinatario() {
    const nombre = document.getElementById('fEncDestinatarioBuscar').value.trim();
    const resultEl = document.getElementById('fEncDestinatarioResult');
    if (!nombre) { resultEl.textContent = 'Ingresa un nombre de destinatario para buscar'; return; }
    resultEl.innerHTML = '<span style="color:var(--text-light)">Buscando...</span>';
    try {
      const res = await API.buscarEncomiendaPorDestinatario(nombre);
      if (res && (res.id || res.persona_id)) {
        document.getElementById('fEncDestinatario').value = res.destinatario || '';
        if (res.dni) document.getElementById('fEncDni').value = res.dni;
        const proc = document.getElementById('fEncProcedencia');
        if (res.procedencia) proc.value = res.procedencia;
        const dest = document.getElementById('fEncDestino');
        if (res.destino) dest.value = res.destino;
        if (res.peso) document.getElementById('fEncPeso').value = res.peso;
        if (res.descripcion) document.getElementById('fEncDesc').value = res.descripcion;
        resultEl.innerHTML = '<span style="color:var(--success);font-weight:600">✓ ' + (res.id ? 'Encomienda encontrada' : 'Persona encontrada') + '. Datos auto-completados.</span>';
        document.getElementById('fEncDestinatario').focus();
      } else {
        resultEl.innerHTML = '<span style="color:var(--danger)">No se encontró encomienda con ese destinatario. Completa los datos manualmente.</span>';
      }
    } catch {
      resultEl.innerHTML = '<span style="color:var(--danger)">Error al buscar. Completa los datos manualmente.</span>';
    }
  },

  async buscarDestinatarioAuto() {
    const nombre = document.getElementById('fEncDestinatario').value.trim();
    const resultEl = document.getElementById('fEncDestinatarioResult');
    if (!nombre || nombre.length < 3) return;
    try {
      const res = await API.buscarEncomiendaPorDestinatario(nombre);
      if (res && (res.id || res.persona_id)) {
        if (res.dni) document.getElementById('fEncDni').value = res.dni;
        const proc = document.getElementById('fEncProcedencia');
        if (res.procedencia) proc.value = res.procedencia;
        const dest = document.getElementById('fEncDestino');
        if (res.destino) dest.value = res.destino;
        if (res.peso) document.getElementById('fEncPeso').value = res.peso;
        if (res.descripcion) document.getElementById('fEncDesc').value = res.descripcion;
        if (resultEl) resultEl.innerHTML = '<span style="color:var(--success);font-weight:600">✓ Datos auto-completados de envío anterior.</span>';
      }
    } catch {}
  },

  async guardarEncomienda() {
    const persona_id = await this.guardarPersonaSiNueva('fEnc');
    const destinatario = document.getElementById('fEncDestinatario').value.trim();

    if (!destinatario) { alert('Ingresa el nombre del destinatario'); return; }
    if (!document.getElementById('fEncDestino').value) { alert('Selecciona un destino'); return; }

    const data = {
      viaje_id: this.viajeActual.id,
      persona_id,
      destinatario,
      dni: document.getElementById('fEncDni').value.trim(),
      procedencia: document.getElementById('fEncProcedencia').value,
      destino: document.getElementById('fEncDestino').value,
      peso: document.getElementById('fEncPeso').value || null,
      descripcion: document.getElementById('fEncDesc').value.trim(),
      registrado_por: this.usuario.id
    };

    try {
      let res;
      if (this.editando && this.editando.id) {
        if (navigator.onLine) {
          res = await API.request('PUT', '/encomiendas.php?id=' + this.editando.id, data);
        }
      } else {
        if (navigator.onLine) {
          res = await API.crearEncomienda(data);
        } else {
          await OfflineDB.guardarPendiente('encomiendas', 'insert', data, 'local_' + Date.now());
        }
      }
      this.cerrarModal();
      this.cargarEncomiendas();
      Sincronizador.iniciar();
      if (res && res.advertencia) {
        setTimeout(() => alert(res.advertencia), 300);
      }
    } catch (e) {
      await OfflineDB.guardarPendiente('encomiendas', 'insert', data, 'local_' + Date.now());
      this.cerrarModal();
      this.cargarEncomiendas();
    }
  },

  async eliminarEncomienda(id) {
    if (!confirm('¿Eliminar esta encomienda?')) return;
    try {
      await API.eliminarEncomienda(id);
      this.cargarEncomiendas();
    } catch (e) {
      alert('Error al eliminar');
    }
  },

  async mostrarNuevoViaje() {
    document.getElementById('pageTitle').textContent = 'Nuevo Viaje';
    this.mostrarPagina('nuevo-viaje');

    try {
      const [embarcaciones, rutas] = await Promise.all([
        API.getEmbarcaciones(),
        API.getRutas()
      ]);

      const html = `
        <div class="card">
          <div class="form-group">
            <label>Embarcación</label>
            <select id="fViajeEmbarcacion">
              <option value="">Seleccionar...</option>
              ${embarcaciones.map(e => `<option value="${e.id}">${e.nombre}${e.capacidad_asientos ? ' · ' + e.capacidad_asientos + ' asientos' : ''}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Ruta</label>
            <select id="fViajeRuta">
              <option value="">Seleccionar...</option>
              ${rutas.map(r => `<option value="${r.id}">${r.nombre}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Sentido</label>
            <select id="fViajeSentido">
              <option value="ida">Ida</option>
              <option value="retorno">Retorno</option>
            </select>
          </div>
          <div class="form-group">
            <label>Fecha</label>
            <input type="date" id="fViajeFecha" value="${this.fechaHoyLocal()}" min="${this.fechaHoyLocal()}">
          </div>
          <div class="form-group">
            <label>Hora de salida</label>
            <div class="time-row">
              <select id="fViajeHoraH">
                <option value="">--</option>
                ${Array.from({length: 12}, (_, i) => `<option value="${i+1}">${i+1}</option>`).join('')}
              </select>
              <span>:</span>
              <select id="fViajeHoraM">
                <option value="">--</option>
                ${Array.from({length: 60}, (_, i) => `<option value="${String(i).padStart(2,'0')}">${String(i).padStart(2,'0')}</option>`).join('')}
              </select>
              <select id="fViajeHoraA">
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Observación (opcional)</label>
            <input type="text" id="fViajeObs" placeholder="Notas adicionales">
          </div>
          <button class="btn btn-primary" onclick="App.crearViaje()">Crear Viaje</button>
        </div>
        <button class="btn btn-outline" onclick="App.volver()" style="margin-top:8px">Cancelar</button>
      `;
      document.getElementById('nuevoViajeContent').innerHTML = html;
    } catch (e) {
      document.getElementById('nuevoViajeContent').innerHTML = `
        <div class="empty-state">
          <p>Error al cargar datos. Verifica conexión.</p>
          <button class="btn btn-primary" onclick="App.mostrarNuevoViaje()">Reintentar</button>
        </div>`;
    }
  },

  async crearViaje() {
    const data = {
      embarcacion_id: document.getElementById('fViajeEmbarcacion').value,
      ruta_id: document.getElementById('fViajeRuta').value,
      sentido: document.getElementById('fViajeSentido').value,
      fecha: document.getElementById('fViajeFecha').value,
      hora_salida: (() => {
        const h = document.getElementById('fViajeHoraH').value;
        const m = document.getElementById('fViajeHoraM').value;
        const a = document.getElementById('fViajeHoraA').value;
        if (!h || !m) return null;
        let h24 = parseInt(h);
        if (a === 'PM' && h24 !== 12) h24 += 12;
        if (a === 'AM' && h24 === 12) h24 = 0;
        return String(h24).padStart(2,'0') + ':' + m + ':00';
      })(),
      observacion: document.getElementById('fViajeObs').value.trim() || null,
      registrado_por: this.usuario.id
    };

    if (!data.embarcacion_id) { alert('Selecciona una embarcación'); return; }
    if (!data.ruta_id) { alert('Selecciona una ruta'); return; }
    const errorProgramacion = this.validarProgramacionViaje(data.fecha, data.hora_salida);
    if (errorProgramacion) { alert(errorProgramacion); return; }

    try {
      await API.crearViaje(data);
      alert('Viaje creado correctamente');
      this.cargarDashboard();
    } catch (e) {
      alert('Error al crear viaje: ' + e.message);
    }
  },

  fabAction() {
    if (this.paginaActual === 'viaje' && this.viajeActual.estado !== 'finalizado' && this.viajeActual.estado !== 'anulado') {
      if (this.tabActual === 'pasajeros') {
        this.mostrarFormPasajero();
      } else {
        this.mostrarFormEncomienda();
      }
    }
  },

  abrirModal(titulo, contenido) {
    document.getElementById('modalContent').innerHTML = `
      <h2>${titulo}</h2>
      ${contenido}
    `;
    document.getElementById('modal').classList.remove('hidden');
  },

  cerrarModal() {
    document.getElementById('modal').classList.add('hidden');
  },

  logout() {
    if (!confirm('¿Cerrar sesión?')) return;
    sessionStorage.removeItem('fluvial_user');
    this.usuario = null;
    document.getElementById('app').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    document.getElementById('loginError').style.display = 'none';
  },

  async mostrarAdmin() {
    document.getElementById('pageTitle').textContent = 'Administración';
    this.mostrarPagina('admin');
    const el = document.getElementById('adminContent');
    if (!el.querySelector('.tab-bar')) {
      el.innerHTML = `
        <div class="tab-bar">
          <button class="active" onclick="App.cargarAdminComunidades()">Comunidades</button>
          <button onclick="App.cargarAdminRutas()">Rutas</button>
          <button onclick="App.cargarAdminEmbarcaciones()">Embarcaciones</button>
          <button onclick="App.cargarAdminReporte()">Reporte</button>
          <button onclick="App.cargarAdminUsuarios()">Usuarios</button>
        </div>
        <div id="adminComunidadesContent" class="tab-content"></div>
        <div id="adminRutasContent" class="tab-content hidden"></div>
        <div id="adminEmbarcacionesContent" class="tab-content hidden"></div>
        <div id="adminReporteContent" class="tab-content hidden"></div>
        <div id="adminUsuariosContent" class="tab-content hidden"></div>
      `;
      this.cargarAdminComunidades();
    }
  },

  async cargarAdminComunidades() {
    const adminEl = document.getElementById('adminContent');
    adminEl.querySelectorAll('.tab-bar button').forEach((b, i) => b.classList.toggle('active', i === 0));
    adminEl.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    const el = document.getElementById('adminComunidadesContent');
    el.classList.remove('hidden');

    if (!this._comunidadesCache) {
      el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      try {
        this._comunidadesCache = await API.getComunidades();
      } catch {
        el.innerHTML = '<div class="empty-state"><p>Error al cargar</p></div>';
        return;
      }
      this._renderAdminComunidades(el, '');
      const input = document.getElementById('buscarComunidad');
      if (input) {
        input.removeEventListener('input', this._onBuscarComunidadInput);
        this._onBuscarComunidadInput = () => {
          const c = document.getElementById('adminComunidadesList');
          const v = document.getElementById('buscarComunidad').value;
          this._renderAdminComunidadesList(c, v);
        };
        input.addEventListener('input', this._onBuscarComunidadInput);
      }
    }
  },

  _renderAdminComunidades(el, filter) {
    el.innerHTML = `
      <div class="card" style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
          <div>
            <div style="font-size:12px;color:var(--text-light);font-weight:700;text-transform:uppercase">Comunidades registradas</div>
            <div style="font-size:26px;font-weight:800;color:var(--text)">${this._comunidadesCache.length}</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="App.mostrarFormComunidad()" style="width:auto">+ Agregar</button>
        </div>
      </div>
      <div class="search-box" style="margin-bottom:10px">
        <input type="text" id="buscarComunidad" placeholder="Buscar comunidad por nombre...">
      </div>
      <div id="adminComunidadesList"></div>
    `;
    this._renderAdminComunidadesList(document.getElementById('adminComunidadesList'), filter || '');
  },

  _renderAdminComunidadesList(container, filter) {
    const term = (filter || '').toLowerCase();
    const filtered = this._comunidadesCache.filter(c => c.nombre.toLowerCase().includes(term));
    container.innerHTML = filtered.length === 0
      ? '<div class="empty-state"><p>' + (term ? 'Sin resultados' : 'No hay comunidades') + '</p></div>'
      : filtered.map(c => `
          <div class="community-card">
            <div class="community-card__mark">${(c.nombre || '?').trim().charAt(0).toUpperCase()}</div>
            <div class="community-card__body">
              <div class="community-card__title">${c.nombre}</div>
              <div class="community-card__meta">Disponible para rutas, embarques y destinos</div>
            </div>
            <div class="community-card__actions">
              <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarComunidad(${c.id}, '${c.nombre.replace(/'/g, "\\'")}')">Editar</button>
              <button class="btn btn-danger btn-sm" onclick="App.eliminarComunidad(${c.id})">Eliminar</button>
            </div>
          </div>
        `).join('');
    if (filtered.length > 0) {
      container.innerHTML = `<div class="community-grid">${container.innerHTML}</div>`;
    }
  },

  mostrarFormComunidad() {
    this.editando = null;
    this.abrirModal('Nueva Comunidad', `
      <div class="form-group">
        <label>Nombre de la comunidad</label>
        <input type="text" id="fComNombre" placeholder="Ej: Nuevo Chosica">
      </div>
      <button class="btn btn-primary" onclick="App.guardarComunidad()">Guardar</button>
    `);
  },

  mostrarEditarComunidad(id, nombre) {
    this.editando = { id };
    this.abrirModal('Editar Comunidad', `
      <div class="form-group">
        <label>Nombre de la comunidad</label>
        <input type="text" id="fComNombre" value="${nombre}">
      </div>
      <button class="btn btn-primary" onclick="App.guardarComunidad()">Guardar</button>
    `);
  },

  async guardarComunidad() {
    const nombre = document.getElementById('fComNombre').value.trim();
    if (!nombre) { alert('Ingresa el nombre'); return; }

    try {
      if (this.editando && this.editando.id) {
        await API.actualizarComunidad(this.editando.id, { nombre });
      } else {
        await API.crearComunidad({ nombre });
      }
      this.cerrarModal();
      await this.cargarComunidades();
      delete this._comunidadesCache;
      this.cargarAdminComunidades();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async eliminarComunidad(id) {
    if (!confirm('¿Eliminar esta comunidad?')) return;
    try {
      await API.eliminarComunidad(id);
      await this.cargarComunidades();
      delete this._comunidadesCache;
      this.cargarAdminComunidades();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  rolUsuarioLabel(rol) {
    return ({
      administrador: 'Administrador',
      secretaria: 'Secretaria',
      motorista: 'Motorista',
      llenador: 'Llenador',
      cobrador: 'Cobrador'
    })[rol] || rol;
  },

  async cargarAdminUsuarios() {
    const adminEl = document.getElementById('adminContent');
    adminEl.querySelectorAll('.tab-bar button').forEach((b, i) => b.classList.toggle('active', i === 4));
    adminEl.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    const el = document.getElementById('adminUsuariosContent');
    el.classList.remove('hidden');
    el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try {
      this._usuariosCache = await API.getUsuarios();
      this._renderAdminUsuarios(el, '');
      const input = document.getElementById('buscarUsuarioAdmin');
      if (input) {
        input.oninput = () => this._renderAdminUsuariosList(document.getElementById('adminUsuariosList'), input.value);
      }
    } catch (e) {
      el.innerHTML = '<div class="empty-state"><p>Error al cargar usuarios</p></div>';
    }
  },

  _renderAdminUsuarios(el, filter) {
    const activos = (this._usuariosCache || []).filter(u => Number(u.activo) === 1).length;
    el.innerHTML = `
      <div class="card" style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
          <div>
            <div style="font-size:12px;color:var(--text-light);font-weight:700;text-transform:uppercase">Usuarios registrados</div>
            <div style="font-size:26px;font-weight:800;color:var(--text)">${activos}</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="App.mostrarFormUsuarioAdmin()" style="width:auto">+ Agregar</button>
        </div>
      </div>
      <div class="search-box" style="margin-bottom:10px">
        <input type="text" id="buscarUsuarioAdmin" placeholder="Buscar por nombre, usuario o rol...">
      </div>
      <div id="adminUsuariosList"></div>
    `;
    this._renderAdminUsuariosList(document.getElementById('adminUsuariosList'), filter || '');
  },

  _renderAdminUsuariosList(container, filter) {
    const term = (filter || '').toLowerCase();
    const usuarios = (this._usuariosCache || []).filter(u =>
      (u.nombre || '').toLowerCase().includes(term) ||
      (u.usuario || '').toLowerCase().includes(term) ||
      this.rolUsuarioLabel(u.rol).toLowerCase().includes(term)
    );
    container.innerHTML = usuarios.length === 0
      ? '<div class="empty-state"><p>' + (term ? 'Sin resultados' : 'No hay usuarios') + '</p></div>'
      : usuarios.map(u => {
          const inactivo = Number(u.activo) !== 1;
          const esActual = this.usuario && Number(this.usuario.id) === Number(u.id);
          return `
            <div class="list-item" style="${inactivo ? 'opacity:.62' : ''}">
              <div class="title">${this.escapeHtml(u.nombre)}</div>
              <div class="subtitle">
                Usuario: ${this.escapeHtml(u.usuario)} | Rol: ${this.rolUsuarioLabel(u.rol)} | ${inactivo ? 'Inactivo' : 'Activo'}
              </div>
              <div class="btn-group">
                <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarUsuarioAdmin(${u.id})">Editar</button>
                ${!inactivo && !esActual ? `<button class="btn btn-danger btn-sm" onclick="App.eliminarUsuarioAdmin(${u.id})">Desactivar</button>` : ''}
              </div>
            </div>
          `;
        }).join('');
  },

  formUsuarioAdminHtml(data = {}) {
    const editando = Boolean(data.id);
    const rolActual = data.rol === 'cobrador' ? 'llenador' : data.rol;
    return `
      <div class="form-group">
        <label>Nombre completo</label>
        <input type="text" id="fUsuarioNombre" value="${this.escapeHtml(data.nombre || '')}" placeholder="Ej: Juan Perez">
      </div>
      <div class="form-group">
        <label>Usuario de acceso</label>
        <input type="text" id="fUsuarioLogin" value="${this.escapeHtml(data.usuario || '')}" placeholder="Ej: jperez">
      </div>
      <div class="form-group">
        <label>Rol predeterminado</label>
        <select id="fUsuarioRol">
          ${['administrador', 'secretaria', 'motorista', 'llenador'].map(r => `<option value="${r}" ${rolActual === r ? 'selected' : ''}>${this.rolUsuarioLabel(r)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>${editando ? 'Nueva clave (opcional)' : 'Clave'}</label>
        <input type="password" id="fUsuarioPassword" placeholder="${editando ? 'Dejar vacio para mantener la actual' : 'Clave de acceso'}">
      </div>
      ${editando ? `
        <div class="form-group">
          <label>Estado</label>
          <select id="fUsuarioActivo">
            <option value="1" ${Number(data.activo) === 1 ? 'selected' : ''}>Activo</option>
            <option value="0" ${Number(data.activo) !== 1 ? 'selected' : ''}>Inactivo</option>
          </select>
        </div>
      ` : ''}
      <button class="btn btn-primary" onclick="App.guardarUsuarioAdmin()">Guardar</button>
    `;
  },

  mostrarFormUsuarioAdmin() {
    this.editando = null;
    this.abrirModal('Nuevo Usuario', this.formUsuarioAdminHtml());
  },

  mostrarEditarUsuarioAdmin(id) {
    const usuario = (this._usuariosCache || []).find(u => Number(u.id) === Number(id));
    if (!usuario) { alert('Usuario no encontrado'); return; }
    this.editando = usuario;
    this.abrirModal('Editar Usuario', this.formUsuarioAdminHtml(usuario));
  },

  async guardarUsuarioAdmin() {
    const nombre = document.getElementById('fUsuarioNombre').value.trim();
    const usuario = document.getElementById('fUsuarioLogin').value.trim();
    const rol = document.getElementById('fUsuarioRol').value;
    const password = document.getElementById('fUsuarioPassword').value.trim();
    const activoEl = document.getElementById('fUsuarioActivo');

    if (!nombre || !usuario || !rol) { alert('Completa nombre, usuario y rol'); return; }
    if (!this.editando && !password) { alert('Ingresa una clave'); return; }
    if (this.editando && this.usuario && Number(this.editando.id) === Number(this.usuario.id) && activoEl && activoEl.value === '0') {
      alert('No puedes desactivar tu propio usuario mientras estas conectado');
      return;
    }

    const data = { nombre, usuario, rol, password };
    if (activoEl) data.activo = activoEl.value;

    try {
      if (this.editando && this.editando.id) {
        await API.actualizarUsuario(this.editando.id, data);
      } else {
        await API.crearUsuario(data);
      }
      this.cerrarModal();
      delete this._usuariosCache;
      this.cargarAdminUsuarios();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async eliminarUsuarioAdmin(id) {
    if (!confirm('Desactivar este usuario?')) return;
    try {
      await API.eliminarUsuario(id);
      delete this._usuariosCache;
      this.cargarAdminUsuarios();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async cargarAdminRutas() {
    const adminEl = document.getElementById('adminContent');
    adminEl.querySelectorAll('.tab-bar button').forEach((b, i) => b.classList.toggle('active', i === 1));
    adminEl.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    const el = document.getElementById('adminRutasContent');
    el.classList.remove('hidden');

    if (!this._rutasCache) {
      el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      try {
        const [rutas] = await Promise.all([
          API.getRutas()
        ]);
        this._rutasCache = rutas;
      } catch {
        el.innerHTML = '<div class="empty-state"><p>Error al cargar</p></div>';
        return;
      }
      this._renderAdminRutas(el, '');
      const input = document.getElementById('buscarRuta');
      if (input) {
        input.removeEventListener('input', this._onBuscarRutaInput);
        this._onBuscarRutaInput = () => {
          const c = document.getElementById('adminRutasList');
          const v = document.getElementById('buscarRuta').value;
          this._renderAdminRutasList(c, v);
        };
        input.addEventListener('input', this._onBuscarRutaInput);
      }
    }
  },

  _renderAdminRutas(el, filter) {
    el.innerHTML = `
      <button class="btn btn-primary" onclick="App.mostrarFormRutaAdmin()" style="margin-bottom:10px">+ Agregar ruta</button>
      <div class="search-box">
        <input type="text" id="buscarRuta" placeholder="Buscar ruta...">
      </div>
      <div id="adminRutasList"></div>
    `;
    this._renderAdminRutasList(document.getElementById('adminRutasList'), filter || '');
  },

  _renderAdminRutasList(container, filter) {
    const term = (filter || '').toLowerCase();
    const filtered = this._rutasCache.filter(r =>
      r.nombre.toLowerCase().includes(term) ||
      r.origen.toLowerCase().includes(term) ||
      r.destino.toLowerCase().includes(term)
    );
    container.innerHTML = filtered.length === 0
      ? '<div class="empty-state"><p>' + (term ? 'Sin resultados' : 'No hay rutas') + '</p></div>'
      : filtered.map(r => `
          <div class="list-item">
            <div class="title">${r.nombre}</div>
            <div class="subtitle">${(r.paradas && r.paradas.length ? r.paradas : [r.origen, r.destino]).join(' → ')}</div>
            <div class="btn-group">
              <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarRutaAdmin(${r.id})">Editar</button>
              <button class="btn btn-danger btn-sm" onclick="App.eliminarRutaAdmin(${r.id})">Eliminar</button>
            </div>
          </div>
        `).join('');
  },

  formRutaAdminHtml(data = {}) {
    const intermedias = data.paradas && data.paradas.length
      ? data.paradas.filter(p => p !== data.origen && p !== data.destino).join('\n')
      : '';
    const tarifaCompleta = this.precioRutaCompletaAdmin(data);
    const tarifasHtml = this.tarifasRutaAdminHtml(data);
    const plantillaHtml = !data.id ? `
      <div class="form-group">
        <label>Copiar datos de una ruta existente</label>
        <select id="fRutaPlantilla" onchange="App.copiarRutaPlantillaAdmin(this.value)">
          <option value="">Crear desde cero...</option>
          ${(this._rutasCache || []).map(r => `<option value="${r.id}">${r.nombre}</option>`).join('')}
        </select>
      </div>
    ` : '';
    return `
      ${plantillaHtml}
      <div class="form-group">
        <label>Nombre de la ruta</label>
        <input type="text" id="fRutaNombre" value="${data.nombre || ''}" placeholder="Ej: Nieva - Imaza">
      </div>
      <div class="form-group">
        <label>Origen</label>
        <select id="fRutaOrigen" onchange="App.onRutaExtremosChange()">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(data.origen, PUNTOS_EMBARQUE, false)}
        </select>
      </div>
      <div class="form-group">
        <label>Paradas intermedias</label>
        <textarea id="fRutaParadas" rows="4" placeholder="Una parada por linea" oninput="App.programarActualizacionTarifasRutaAdmin()">${intermedias}</textarea>
        <div style="display:flex;gap:6px;margin-top:6px">
          <select id="fRutaParadaAgregar">
            <option value="">Agregar comunidad...</option>
            ${PUNTOS_EMBARQUE.map(p => `<option value="${p}">${p}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-secondary btn-sm" onclick="App.agregarParadaRutaAdmin()" style="width:auto">Agregar</button>
        </div>
      </div>
      <div class="form-group">
        <label>Destino</label>
        <select id="fRutaDestino" onchange="App.onRutaExtremosChange()">
          <option value="">Seleccionar...</option>
          ${this.comboOptions(data.destino, PUNTOS_EMBARQUE, false)}
        </select>
      </div>
      <div class="form-group">
        <label>Precio ruta completa</label>
        <input type="number" id="fRutaPrecioCompleto" value="${tarifaCompleta}" step="0.5" min="0" placeholder="0.00" oninput="App.actualizarPrecioCompletoRutaAdmin()">
      </div>
      <div id="fRutaTarifasBox">${tarifasHtml}</div>
      <button class="btn btn-primary" onclick="App.guardarRutaAdmin()">Guardar</button>
    `;
  },

  precioRutaCompletaAdmin(data = {}) {
    const puntos = this.puntosRutaAdminFormulario(data);
    if (puntos.length < 2) return '';
    const origen = puntos[0];
    const destino = puntos[puntos.length - 1];
    const tarifa = (data.tarifas || []).find(t => t.origen === origen && t.destino === destino);
    return tarifa ? tarifa.precio : '';
  },

  agregarParadaRutaAdmin() {
    const select = document.getElementById('fRutaParadaAgregar');
    const textarea = document.getElementById('fRutaParadas');
    if (!select || !textarea || !select.value) return;
    const actuales = textarea.value.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
    if (!actuales.includes(select.value)) {
      actuales.push(select.value);
      textarea.value = actuales.join('\n');
      this.actualizarTarifasRutaAdmin();
    }
    select.value = '';
  },

  copiarRutaPlantillaAdmin(id) {
    if (!id) return;
    const ruta = (this._rutasCache || []).find(r => r.id == id);
    if (!ruta) return;

    const nombre = document.getElementById('fRutaNombre');
    const origen = document.getElementById('fRutaOrigen');
    const destino = document.getElementById('fRutaDestino');
    const paradas = document.getElementById('fRutaParadas');
    const precioCompleto = document.getElementById('fRutaPrecioCompleto');
    if (!nombre || !origen || !destino || !paradas) return;

    nombre.value = ruta.nombre || '';
    origen.value = ruta.origen || '';
    destino.value = ruta.destino || '';
    const puntos = Array.isArray(ruta.paradas) && ruta.paradas.length
      ? ruta.paradas
      : [ruta.origen, ruta.destino].filter(Boolean);
    paradas.value = puntos
      .filter(p => p !== ruta.origen && p !== ruta.destino)
      .join('\n');

    this._tarifasAutocompletar = (ruta.tarifas || []).map(t => ({
      origen: t.origen,
      destino: t.destino,
      precio: t.precio
    }));
    const tarifaCompleta = this._tarifasAutocompletar.find(t => t.origen === ruta.origen && t.destino === ruta.destino);
    if (precioCompleto) precioCompleto.value = tarifaCompleta ? tarifaCompleta.precio : '';
    this.actualizarTarifasRutaAdmin();
  },

  actualizarNombreRutaAdmin() {
    const nombre = document.getElementById('fRutaNombre');
    const origen = document.getElementById('fRutaOrigen');
    const destino = document.getElementById('fRutaDestino');
    if (!nombre || !origen || !destino || !origen.value || !destino.value) return;
    const esperado = `${origen.value} - ${destino.value}`;
    if (!nombre.value.trim() || /^.+\s-\s.+$/.test(nombre.value.trim())) {
      nombre.value = esperado;
    }
  },

  onRutaExtremosChange() {
    const origen = document.getElementById('fRutaOrigen').value.trim();
    const destino = document.getElementById('fRutaDestino').value.trim();
    if (!origen || !destino) return;
    this.autocompletarRutaDesdeExistente();
    this.actualizarTarifasRutaAdmin();
  },

  autocompletarRutaDesdeExistente() {
    if (this.editando && this.editando.id) return;
    const origen = document.getElementById('fRutaOrigen').value.trim();
    const destino = document.getElementById('fRutaDestino').value.trim();
    const paradasEl = document.getElementById('fRutaParadas');
    if (!origen || !destino || !paradasEl) return;
    const puedeRellenarParadas = !paradasEl.value.trim();

    const normalizar = v => (v || '').trim().toLowerCase();
    const rutas = this._rutasCache || [];
    const candidatas = rutas
      .map(r => ({
        ruta: r,
        invertida: normalizar(r.origen) === normalizar(destino) && normalizar(r.destino) === normalizar(origen),
        directa: normalizar(r.origen) === normalizar(origen) && normalizar(r.destino) === normalizar(destino)
      }))
      .filter(c => c.directa || c.invertida)
      .sort((a, b) => {
        const score = c => ((c.ruta.paradas || []).length * 10) + ((c.ruta.tarifas || []).length);
        return score(b) - score(a);
      });
    const candidata = candidatas[0];
    const base = candidata && candidata.ruta;
    if (!base || !Array.isArray(base.paradas) || base.paradas.length < 2) return;

    const paradas = candidata.invertida ? [...base.paradas].reverse() : base.paradas;
    const intermedias = paradas.filter(p => normalizar(p) !== normalizar(origen) && normalizar(p) !== normalizar(destino));
    if (puedeRellenarParadas) {
      paradasEl.value = intermedias.join('\n');
    }

    const tarifas = (base.tarifas || []).map(t => !candidata.invertida
      ? { origen: t.origen, destino: t.destino, precio: t.precio }
      : { origen: t.destino, destino: t.origen, precio: t.precio }
    );
    this._tarifasAutocompletar = tarifas;
    const precioCompleto = document.getElementById('fRutaPrecioCompleto');
    const tarifaCompleta = tarifas.find(t => normalizar(t.origen) === normalizar(origen) && normalizar(t.destino) === normalizar(destino));
    if (precioCompleto && tarifaCompleta) precioCompleto.value = tarifaCompleta.precio;
  },

  leerTarifasRutaAdmin() {
    return Array.from(document.querySelectorAll('.fRutaTarifa'))
      .map(input => ({
        origen: input.dataset.origen,
        destino: input.dataset.destino,
        precio: input.value
      }))
      .filter(t => t.precio !== '');
  },

  programarActualizacionTarifasRutaAdmin() {
    clearTimeout(this._tarifasRutaTimer);
    this._tarifasRutaTimer = setTimeout(() => this.actualizarTarifasRutaAdmin(), 250);
  },

  actualizarPrecioCompletoRutaAdmin() {
    const input = document.getElementById('fRutaPrecioCompleto');
    const box = document.getElementById('fRutaTarifasBox');
    if (!input || !box) return;
    const origen = document.getElementById('fRutaOrigen').value.trim();
    const destino = document.getElementById('fRutaDestino').value.trim();
    const tarifa = Array.from(document.querySelectorAll('.fRutaTarifa'))
      .find(el => el.dataset.origen === origen && el.dataset.destino === destino);
    if (tarifa) tarifa.value = input.value;
  },

  actualizarTarifasRutaAdmin() {
    const box = document.getElementById('fRutaTarifasBox');
    if (!box) return;
    const origen = document.getElementById('fRutaOrigen').value.trim();
    const destino = document.getElementById('fRutaDestino').value.trim();
    if (!origen || !destino) return;
    const intermedias = document.getElementById('fRutaParadas').value
      .split(/\r?\n/)
      .map(p => p.trim())
      .filter(Boolean);
    const paradas = [origen, ...intermedias, destino].filter(Boolean);
    const precioCompleto = document.getElementById('fRutaPrecioCompleto');
    box.innerHTML = this.tarifasRutaAdminHtml({
      origen,
      destino,
      paradas: [...new Set(paradas)],
      tarifas: [...(this._tarifasAutocompletar || []), ...this.leerTarifasRutaAdmin()]
    });
    this._tarifasAutocompletar = null;
    if (precioCompleto) this.actualizarPrecioCompletoRutaAdmin();
  },

  puntosRutaAdminFormulario(data = {}) {
    const origen = data.origen || '';
    const destino = data.destino || '';
    if (data.paradas && data.paradas.length) return data.paradas.filter(Boolean);
    return [origen, destino].filter(Boolean);
  },

  tarifasRutaAdminHtml(data = {}) {
    const puntos = this.puntosRutaAdminFormulario(data);
    if (puntos.length < 2) {
      return '<p style="font-size:12px;color:var(--text-light);margin-bottom:10px">Guarda origen, destino y paradas para configurar tarifas por tramo.</p>';
    }
    const tarifas = data.tarifas || [];
    const normalizar = v => (v || '').trim().toLowerCase();
    const buscarPrecio = (origen, destino) => {
      const exacta = tarifas.find(t => normalizar(t.origen) === normalizar(origen) && normalizar(t.destino) === normalizar(destino));
      if (exacta) return exacta.precio;
      const inversa = tarifas.find(t => normalizar(t.origen) === normalizar(destino) && normalizar(t.destino) === normalizar(origen));
      return inversa ? inversa.precio : '';
    };
    const filas = [];
    for (let i = 0; i < puntos.length; i++) {
      for (let j = i + 1; j < puntos.length; j++) {
        const origen = puntos[i];
        const destino = puntos[j];
        const precio = buscarPrecio(origen, destino);
        filas.push(`
          <div style="display:grid;grid-template-columns:1fr 1fr 110px;gap:6px;align-items:center;margin-bottom:6px">
            <span style="font-size:12px">${origen}</span>
            <span style="font-size:12px">${destino}</span>
            <div style="display:flex;align-items:center;gap:4px">
              <span style="font-size:12px;color:var(--text-light)">S/</span>
              <input type="number" class="fRutaTarifa" data-origen="${origen}" data-destino="${destino}" value="${precio}" step="0.5" min="0" placeholder="0.00">
            </div>
          </div>
        `);
      }
    }
    return `
      <div class="form-group">
        <label>Tarifas por tramo</label>
        <div style="max-height:220px;overflow:auto;border:1px solid #ddd;border-radius:8px;padding:8px">
          <div style="display:grid;grid-template-columns:1fr 1fr 110px;gap:6px;margin-bottom:8px;color:var(--text-light);font-size:11px;font-weight:800;text-transform:uppercase">
            <span>Desde</span>
            <span>Hasta</span>
            <span>Cobrar</span>
          </div>
          ${filas.join('')}
        </div>
      </div>
    `;
  },

  mostrarFormRutaAdmin() {
    this.editando = null;
    this.abrirModal('Nueva Ruta', this.formRutaAdminHtml());
  },

  mostrarEditarRutaAdmin(id) {
    const ruta = (this._rutasCache || []).find(r => r.id == id);
    if (!ruta) { alert('Ruta no encontrada'); return; }
    this.editando = { id };
    this.abrirModal('Editar Ruta', this.formRutaAdminHtml(ruta));
  },

  async guardarRutaAdmin() {
    const nombre = document.getElementById('fRutaNombre').value.trim();
    const origen = document.getElementById('fRutaOrigen').value.trim();
    const destino = document.getElementById('fRutaDestino').value.trim();
    const paradas = document.getElementById('fRutaParadas').value
      .split(/\r?\n/)
      .map(p => p.trim())
      .filter(Boolean);
    const tarifas = this.leerTarifasRutaAdmin();
    if (!nombre || !origen || !destino) { alert('Completa todos los campos'); return; }

    try {
      if (this.editando && this.editando.id) {
        await API.actualizarRuta(this.editando.id, { nombre, origen, destino, paradas, tarifas });
      } else {
        await API.crearRuta({ nombre, origen, destino, paradas, tarifas });
      }
      this.cerrarModal();
      delete this._rutasCache;
      this.cargarAdminRutas();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async eliminarRutaAdmin(id) {
    if (!confirm('¿Eliminar esta ruta?')) return;
    try {
      await API.eliminarRuta(id);
      delete this._rutasCache;
      this.cargarAdminRutas();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async cargarAdminEmbarcaciones() {
    const adminEl = document.getElementById('adminContent');
    adminEl.querySelectorAll('.tab-bar button').forEach((b, i) => b.classList.toggle('active', i === 2));
    adminEl.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    const el = document.getElementById('adminEmbarcacionesContent');
    el.classList.remove('hidden');

    if (!this._embarcacionesCache) {
      el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      try {
        this._embarcacionesCache = await API.getEmbarcaciones();
      } catch {
        el.innerHTML = '<div class="empty-state"><p>Error al cargar</p></div>';
        return;
      }
      this._renderAdminEmbarcaciones(el, '');
      const input = document.getElementById('buscarEmbarcacion');
      if (input) {
        input.removeEventListener('input', this._onBuscarEmbarcacionInput);
        this._onBuscarEmbarcacionInput = () => {
          const c = document.getElementById('adminEmbarcacionesList');
          const v = document.getElementById('buscarEmbarcacion').value;
          this._renderAdminEmbarcacionesList(c, v);
        };
        input.addEventListener('input', this._onBuscarEmbarcacionInput);
      }
    }
  },

  _renderAdminEmbarcaciones(el, filter) {
    el.innerHTML = `
      <button class="btn btn-primary" onclick="App.mostrarFormEmbarcacion()" style="margin-bottom:10px">+ Agregar embarcación</button>
      <div class="search-box">
        <input type="text" id="buscarEmbarcacion" placeholder="Buscar embarcación...">
      </div>
      <div id="adminEmbarcacionesList"></div>
    `;
    this._renderAdminEmbarcacionesList(document.getElementById('adminEmbarcacionesList'), filter || '');
  },

  _renderAdminEmbarcacionesList(container, filter) {
    const term = (filter || '').toLowerCase();
    const filtered = this._embarcacionesCache.filter(e =>
      e.nombre.toLowerCase().includes(term) ||
      (e.placa || '').toLowerCase().includes(term) ||
      (e.motorista_nombre || '').toLowerCase().includes(term)
    );
    container.innerHTML = filtered.length === 0
      ? '<div class="empty-state"><p>' + (term ? 'Sin resultados' : 'No hay embarcaciones') + '</p></div>'
      : filtered.map(e => {
          const data = encodeURIComponent(JSON.stringify({ motorista_id: e.motorista_id, motorista_nombre: e.motorista_nombre, motorista_dni: e.motorista_dni, motorista_licencia: e.motorista_licencia, motorista_clase: e.motorista_clase, tarjeta_propiedad: e.tarjeta_propiedad, capacidad_asientos: e.capacidad_asientos }));
          return `
          <div class="list-item">
            <div class="title">${e.nombre}</div>
            ${e.placa ? `<div class="subtitle">Placa: ${e.placa}</div>` : ''}
            ${e.capacidad_peso ? `<div class="subtitle">Capacidad: ${e.capacidad_peso} kg</div>` : ''}
            ${e.capacidad_asientos ? `<div class="subtitle">Asientos: ${e.capacidad_asientos}</div>` : ''}
            ${e.motorista_nombre ? `<div class="subtitle">Motorista: ${e.motorista_nombre}${e.motorista_licencia ? ' · Lic: ' + e.motorista_licencia : ''}</div>` : ''}
            ${e.tarjeta_propiedad ? `<div class="subtitle">Tarjeta: ${e.tarjeta_propiedad}</div>` : ''}
            <div class="btn-group">
              <button class="btn btn-secondary btn-sm" onclick="App.mostrarEditarEmbarcacion(${e.id}, '${e.nombre.replace(/'/g, "\\'")}', '${(e.placa||'').replace(/'/g, "\\'")}', '${(e.capacidad_peso||'')}', '${data}')">Editar</button>
              <button class="btn btn-danger btn-sm" onclick="App.eliminarEmbarcacion(${e.id})">Eliminar</button>
            </div>
          </div>`;
        }).join('');
  },

  mostrarFormEmbarcacion() {
    this.editando = null;
    this._embMotorista = {};
    this.abrirModal('Nueva Embarcación', this._formEmbarcacionHtml());
    setTimeout(() => { const i = document.getElementById('fEmbMotoristaDni'); if (i) { i.focus(); } }, 100);
  },

  mostrarEditarEmbarcacion(id, nombre, placa, capacidad, extra) {
    this.editando = { id };
    let m = {};
    try { if (extra) m = JSON.parse(decodeURIComponent(extra)); } catch {}
    this._embMotorista = m;
    this.abrirModal('Editar Embarcación', this._formEmbarcacionHtml({ nombre, placa, capacidad, ...m }));
    setTimeout(() => { const i = document.getElementById('fEmbMotoristaDni'); if (i) { i.focus(); } }, 100);
  },

  _formEmbarcacionHtml(data) {
    data = data || {};
    const m = this._embMotorista || {};
    return `
      <div class="form-group">
        <label>Nombre de la embarcación</label>
        <input type="text" id="fEmbNombre" value="${data.nombre || ''}" placeholder="Ej: Lancha Río Grande">
      </div>
      <div class="form-group">
        <label>Placa (opcional)</label>
        <input type="text" id="fEmbPlaca" value="${data.placa || ''}" placeholder="Ej: ABC-123">
      </div>
      <div class="form-group">
        <label>Capacidad de peso en kg (opcional)</label>
        <input type="number" id="fEmbCapacidad" value="${data.capacidad || data.capacidad_peso || ''}" placeholder="Ej: 500" step="0.01">
      </div>
      <div class="form-group">
        <label>Número de asientos</label>
        <input type="number" id="fEmbAsientos" value="${data.capacidad_asientos || ''}" placeholder="Ej: 24" min="1" step="1">
      </div>
      <div class="form-group">
        <label>Tarjeta de propiedad (opcional)</label>
        <input type="text" id="fEmbTarjeta" value="${data.tarjeta_propiedad || ''}" placeholder="N° de tarjeta">
      </div>
      <hr style="margin:14px 0;border-color:#eee">
      <p style="font-size:13px;font-weight:600;color:var(--text);margin-bottom:8px">MOTORISTA ASIGNADO</p>
      <input type="hidden" id="fEmbMotoristaId" value="${m.motorista_id || data.motorista_id || ''}">
      <div class="search-box" style="display:flex;gap:6px;margin-bottom:8px">
        <input type="text" id="fEmbMotoristaDni" placeholder="Buscar motorista por DNI..." style="flex:1" maxlength="8" oninput="this.value=this.value.replace(/[^0-9]/g,'')" onkeydown="if(event.key==='Enter')App.buscarMotoristaEmbarcacion()">
        <button class="btn btn-primary btn-sm" onclick="App.buscarMotoristaEmbarcacion()" style="width:auto;padding:12px 16px">Buscar</button>
      </div>
      <div id="fEmbMotoristaResult" style="font-size:13px;margin-bottom:8px;min-height:20px">${m.motorista_nombre ? '<span style="color:var(--success)">✓ ' + m.motorista_nombre + (m.motorista_dni ? ' (' + m.motorista_dni + ')' : '') + '</span>' : ''}</div>
      <div class="form-group">
        <label>Licencia (opcional)</label>
        <input type="text" id="fEmbMotoristaLicencia" value="${m.motorista_licencia || data.motorista_licencia || ''}" placeholder="N° de licencia">
      </div>
      <div class="form-group">
        <label>Clase (opcional)</label>
        <input type="text" id="fEmbMotoristaClase" value="${m.motorista_clase || data.motorista_clase || ''}" placeholder="Ej: AII, BII">
      </div>
      <button class="btn btn-primary" onclick="App.guardarEmbarcacion()" style="margin-top:6px">Guardar</button>
    `;
  },

  async buscarMotoristaEmbarcacion() {
    const dni = document.getElementById('fEmbMotoristaDni').value.trim();
    const resultEl = document.getElementById('fEmbMotoristaResult');
    if (!dni) { resultEl.textContent = 'Ingresa un DNI'; return; }
    resultEl.innerHTML = '<span style="color:var(--text-light)">Buscando...</span>';
    try {
      const res = await API.buscarPersonaPorDni(dni);
      if (res && res.id) {
        document.getElementById('fEmbMotoristaId').value = res.id;
        this._embMotorista = { motorista_id: res.id, motorista_nombre: res.nombres, motorista_dni: res.dni, motorista_licencia: res.licencia || '', motorista_clase: res.clase || '' };
        document.getElementById('fEmbMotoristaLicencia').value = res.licencia || '';
        document.getElementById('fEmbMotoristaClase').value = res.clase || '';
        resultEl.innerHTML = '<span style="color:var(--success)">✓ ' + res.nombres + ' (' + res.dni + ')</span>';
      } else {
        document.getElementById('fEmbMotoristaId').value = '';
        this._embMotorista = {};
        resultEl.innerHTML = '<span style="color:var(--danger)">Persona no encontrada con ese DNI.</span>';
      }
    } catch (e) {
      resultEl.textContent = 'Error al buscar';
    }
  },

  async guardarEmbarcacion() {
    const nombre = document.getElementById('fEmbNombre').value.trim();
    const placa = document.getElementById('fEmbPlaca').value.trim() || null;
    const capacidad = document.getElementById('fEmbCapacidad').value.trim() || null;
    const capacidad_asientos = document.getElementById('fEmbAsientos').value.trim() || null;
    const tarjeta = document.getElementById('fEmbTarjeta').value.trim() || null;
    const motorista_id = document.getElementById('fEmbMotoristaId').value || null;
    const licencia = document.getElementById('fEmbMotoristaLicencia').value.trim() || null;
    const clase = document.getElementById('fEmbMotoristaClase').value.trim() || null;
    if (!nombre) { alert('Ingresa el nombre de la embarcación'); return; }

    try {
      if (motorista_id && (licencia || clase)) {
        await API.actualizarPersona(motorista_id, { licencia, clase });
      }
      const data = { nombre, placa, capacidad_peso: capacidad, capacidad_asientos, motorista_id, tarjeta_propiedad: tarjeta };
      if (this.editando && this.editando.id) {
        await API.actualizarEmbarcacion(this.editando.id, data);
      } else {
        await API.crearEmbarcacion(data);
      }
      this.cerrarModal();
      delete this._embarcacionesCache;
      this.cargarAdminEmbarcaciones();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async eliminarEmbarcacion(id) {
    if (!confirm('¿Eliminar esta embarcación?')) return;
    try {
      await API.eliminarEmbarcacion(id);
      delete this._embarcacionesCache;
      this.cargarAdminEmbarcaciones();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  tablaReporteHtml(titulo, rows, columns) {
    rows = rows || [];
    return `
      <div class="card">
        <h3 style="font-size:15px;margin-bottom:10px;color:var(--text)">${titulo}</h3>
        ${rows.length === 0 ? '<p style="font-size:13px;color:var(--text-light)">Sin datos en el periodo.</p>' : `
          <div style="overflow:auto">
            <table style="width:100%;border-collapse:collapse;font-size:13px">
              <thead>
                <tr>${columns.map(c => `<th style="text-align:left;border-bottom:1px solid #dce6ea;padding:8px 6px;color:var(--text-light)">${c[1]}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${rows.map(row => `<tr>${columns.map(c => {
                  const raw = row[c[0]];
                  const value = c[2] ? c[2](raw, row) : (raw || '-');
                  return `<td style="border-bottom:1px solid #eef3f5;padding:8px 6px">${value}</td>`;
                }).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  },

  obtenerRangoReporte() {
    const hoy = this.fechaHoyLocal();
    const now = new Date();
    const fmt = d => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const rango = this.reporteRango || 'mes';
    if (rango === 'custom') {
      return {
        desde: document.getElementById('repDesde') ? document.getElementById('repDesde').value : hoy.slice(0, 8) + '01',
        hasta: document.getElementById('repHasta') ? document.getElementById('repHasta').value : hoy
      };
    }
    if (rango === 'hoy') return { desde: hoy, hasta: hoy };
    if (rango === 'semana') {
      const desde = new Date(now);
      desde.setDate(now.getDate() - 6);
      return { desde: fmt(desde), hasta: hoy };
    }
    if (rango === 'todo') return { desde: '', hasta: '' };
    return { desde: hoy.slice(0, 8) + '01', hasta: hoy };
  },

  cambiarRangoReporte(rango) {
    this.reporteRango = rango;
    this.cargarAdminReporte();
  },

  graficoBarrasReporteHtml(titulo, rows, labelFn, valueKey) {
    rows = (rows || []).slice(0, 6);
    const max = Math.max(...rows.map(r => parseFloat(r[valueKey] || 0)), 0);
    return `
      <div class="card">
        <h3 style="font-size:15px;margin-bottom:10px;color:var(--text)">${titulo}</h3>
        ${rows.length === 0 ? '<p style="font-size:13px;color:var(--text-light)">Sin datos en el periodo.</p>' : rows.map(r => {
          const value = parseFloat(r[valueKey] || 0);
          const width = max ? Math.max(6, (value / max) * 100) : 0;
          return `
            <div style="margin-bottom:10px">
              <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:4px">
                <strong>${labelFn(r)}</strong>
                <span>${value}</span>
              </div>
              <div style="height:10px;background:#edf3f5;border-radius:999px;overflow:hidden">
                <div style="height:100%;width:${width}%;background:var(--accent);border-radius:999px"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  async cargarAdminReporte() {
    const adminEl = document.getElementById('adminContent');
    adminEl.querySelectorAll('.tab-bar button').forEach((b, i) => b.classList.toggle('active', i === 3));
    adminEl.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    const el = document.getElementById('adminReporteContent');
    el.classList.remove('hidden');
    el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

    try {
      const rango = this.obtenerRangoReporte();
      const desde = rango.desde;
      const hasta = rango.hasta;
      const [config, reporte] = await Promise.all([
        API.getConfig(),
        API.getReporte(desde, hasta)
      ]);
      const base = API.base.replace('/backend/api', '/frontend');
      const logoIzq = config.logo_izquierdo ? base + '/' + config.logo_izquierdo : '';
      const logoDer = config.logo_derecho ? base + '/' + config.logo_derecho : '';
      const resumen = reporte.resumen || {};
      const pasajerosResumen = resumen.pasajeros || {};
      const viajesResumen = resumen.viajes || {};
      const encomiendasResumen = resumen.encomiendas || {};

      el.innerHTML = `
        <p style="font-size:13px;color:var(--text-light);margin-bottom:14px">Configura los logos y el título que aparecerán en el encabezado del reporte de viaje.</p>

        <div class="form-group">
          <label>Título central del reporte</label>
          <input type="text" id="fRepTitulo" value="${config.titulo_reporte || ''}" placeholder="Ej: Municipalidad Provincial de ..." style="width:100%">
        </div>
        <button class="btn btn-primary btn-sm" onclick="App.guardarConfigReporte()" style="margin-bottom:16px">Guardar título</button>

        <div style="display:flex;gap:20px;flex-wrap:wrap">
          <div style="flex:1;min-width:200px">
            <label style="font-size:13px;font-weight:600;display:block;margin-bottom:6px">Logo izquierdo</label>
            ${logoIzq ? `<img src="${logoIzq}" style="max-height:110px;max-width:100%;display:block;margin-bottom:8px;border:1px solid #ddd;border-radius:4px;padding:4px">` : '<p style="font-size:12px;color:#999;margin-bottom:8px">Sin logo</p>'}
            <input type="file" id="fRepLogoIzq" accept="image/png,image/jpeg,image/gif,image/webp" style="font-size:13px">
            <button class="btn btn-primary btn-sm" onclick="App.subirLogoReporte('logo_izquierdo')" style="margin-top:6px">Subir</button>
          </div>
          <div style="flex:1;min-width:200px">
            <label style="font-size:13px;font-weight:600;display:block;margin-bottom:6px">Logo derecho</label>
            ${logoDer ? `<img src="${logoDer}" style="max-height:110px;max-width:100%;display:block;margin-bottom:8px;border:1px solid #ddd;border-radius:4px;padding:4px">` : '<p style="font-size:12px;color:#999;margin-bottom:8px">Sin logo</p>'}
            <input type="file" id="fRepLogoDer" accept="image/png,image/jpeg,image/gif,image/webp" style="font-size:13px">
            <button class="btn btn-primary btn-sm" onclick="App.subirLogoReporte('logo_derecho')" style="margin-top:6px">Subir</button>
          </div>
        </div>

        <hr style="margin:16px 0;border-color:#e5ecef">
        <div class="card">
          <div class="btn-group" style="margin-top:0;margin-bottom:10px">
            <button class="btn btn-secondary btn-sm ${this.reporteRango === 'hoy' ? 'active' : ''}" onclick="App.cambiarRangoReporte('hoy')">Hoy</button>
            <button class="btn btn-secondary btn-sm ${this.reporteRango === 'semana' ? 'active' : ''}" onclick="App.cambiarRangoReporte('semana')">7 dias</button>
            <button class="btn btn-secondary btn-sm ${(!this.reporteRango || this.reporteRango === 'mes') ? 'active' : ''}" onclick="App.cambiarRangoReporte('mes')">Este mes</button>
            <button class="btn btn-secondary btn-sm ${this.reporteRango === 'todo' ? 'active' : ''}" onclick="App.cambiarRangoReporte('todo')">Todo</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end">
            <div class="form-group" style="margin-bottom:0">
              <label>Desde</label>
              <input type="date" id="repDesde" value="${desde}">
            </div>
            <div class="form-group" style="margin-bottom:0">
              <label>Hasta</label>
              <input type="date" id="repHasta" value="${hasta}">
            </div>
            <button class="btn btn-primary btn-sm" onclick="App.reporteRango='custom';App.cargarAdminReporte()">Buscar</button>
          </div>
        </div>
        <div class="card">
          <div class="stat"><span class="label">Viajes</span><span class="value">${viajesResumen.total_viajes || 0}</span></div>
          <div class="stat"><span class="label">Pasajeros</span><span class="value">${pasajerosResumen.total_pasajeros || 0}</span></div>
          <div class="stat"><span class="label">Ingresos pasajes</span><span class="value">S/ ${parseFloat(pasajerosResumen.ingresos_pasajes || 0).toFixed(2)}</span></div>
          <div class="stat"><span class="label">Por cobrar</span><span class="value">S/ ${parseFloat(pasajerosResumen.pendiente_cobro || 0).toFixed(2)}</span></div>
          <div class="stat"><span class="label">Encomiendas</span><span class="value">${encomiendasResumen.total_encomiendas || 0}</span></div>
        </div>
        ${this.tablaReporteHtml('Ingresos por forma de pago', reporte.pagos, [
          ['forma_pago', 'Forma de pago', v => this.formaPagoTexto(v)],
          ['pasajeros', 'Pasajeros'],
          ['total', 'Total S/', v => parseFloat(v || 0).toFixed(2)]
        ])}
        ${this.graficoBarrasReporteHtml('Comunidades mas movidas', reporte.comunidades, r => r.comunidad || '-', 'total')}
        ${this.graficoBarrasReporteHtml('Tramos con mas pasajeros', reporte.tramos, r => `${r.procedencia || '-'} -> ${r.destino || '-'}`, 'pasajeros')}
        ${this.graficoBarrasReporteHtml('Pasajeros frecuentes', reporte.pasajeros_frecuentes, r => r.nombre || '-', 'viajes')}
        ${this.tablaReporteHtml('Pasajeros mas frecuentes', reporte.pasajeros_frecuentes, [
          ['nombre', 'Pasajero'],
          ['dni', 'DNI'],
          ['viajes', 'Viajes'],
          ['total_pagado', 'Pagado S/', v => parseFloat(v || 0).toFixed(2)]
        ])}
        ${this.tablaReporteHtml('Comunidades con mas movimiento', reporte.comunidades, [
          ['comunidad', 'Comunidad'],
          ['total', 'Movimientos']
        ])}
        ${this.tablaReporteHtml('Tramos mas usados', reporte.tramos, [
          ['procedencia', 'Desde'],
          ['destino', 'Hasta'],
          ['pasajeros', 'Pasajeros'],
          ['ingresos', 'Ingresos S/', v => parseFloat(v || 0).toFixed(2)]
        ])}
        ${this.tablaReporteHtml('Rutas mas programadas', reporte.rutas, [
          ['ruta', 'Ruta'],
          ['sentido', 'Sentido'],
          ['viajes', 'Viajes']
        ])}
      `;
      this.aplicarVistaReporte();
    } catch (e) {
      el.innerHTML = '<div class="empty-state"><p>Error al cargar configuración</p></div>';
    }
  },

  cambiarVistaReporte(vista) {
    this.vistaReporte = vista;
    this.aplicarVistaReporte();
  },

  aplicarVistaReporte() {
    const el = document.getElementById('adminReporteContent');
    if (!el) return;

    let nav = document.getElementById('reporteVistaNav');
    if (!nav) {
      nav = document.createElement('div');
      nav.id = 'reporteVistaNav';
      nav.className = 'tab-bar';
      nav.style.marginBottom = '10px';
      nav.innerHTML = `
        <button onclick="App.cambiarVistaReporte('estadisticas')">Estadisticas</button>
        <button onclick="App.cambiarVistaReporte('configuracion')">Configuracion</button>
      `;
      el.insertBefore(nav, el.firstChild);
    }

    let config = document.getElementById('reporteConfigBox');
    let stats = document.getElementById('reporteStatsBox');
    if (!config || !stats) {
      const nodes = Array.from(el.children).filter(n => n.id !== 'reporteVistaNav');
      const hrIndex = nodes.findIndex(n => n.tagName === 'HR');
      config = document.createElement('div');
      config.id = 'reporteConfigBox';
      stats = document.createElement('div');
      stats.id = 'reporteStatsBox';
      nodes.forEach((node, idx) => {
        if (idx < hrIndex) config.appendChild(node);
        else if (idx > hrIndex) stats.appendChild(node);
        else node.remove();
      });
      el.appendChild(config);
      el.appendChild(stats);
    }

    const vista = this.vistaReporte || 'estadisticas';
    config.classList.toggle('hidden', vista !== 'configuracion');
    stats.classList.toggle('hidden', vista !== 'estadisticas');
    nav.querySelectorAll('button').forEach(btn => {
      const isStats = btn.textContent.toLowerCase().startsWith('estad');
      btn.classList.toggle('active', (vista === 'estadisticas' && isStats) || (vista === 'configuracion' && !isStats));
    });
  },

  async guardarConfigReporte() {
    const titulo = document.getElementById('fRepTitulo').value.trim();
    try {
      await API.guardarConfig('titulo_reporte', titulo);
      alert('Título guardado');
    } catch (e) {
      alert('Error: ' + e.message);
    }
  },

  async subirLogoReporte(clave) {
    const inputId = clave === 'logo_izquierdo' ? 'fRepLogoIzq' : 'fRepLogoDer';
    const fileInput = document.getElementById(inputId);
    if (!fileInput.files || !fileInput.files[0]) { alert('Selecciona una imagen'); return; }
    try {
      await API.subirLogo(clave, fileInput.files[0]);
      this.cargarAdminReporte();
    } catch (e) {
      alert('Error: ' + e.message);
    }
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
