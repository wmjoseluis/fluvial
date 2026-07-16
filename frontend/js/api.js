const API = {
  base: '/fluvial/backend/api',

  async request(method, endpoint, data = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (data) opts.body = JSON.stringify(data);

    const res = await fetch(this.base + endpoint, opts);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Error de conexión');
    return json;
  },

  login(usuario, password) {
    return this.request('POST', '/login.php', { usuario, password });
  },

  getViajes() {
    return this.request('GET', '/viajes.php');
  },

  getViaje(id) {
    return this.request('GET', '/viajes.php?id=' + id);
  },

  crearViaje(data) {
    return this.request('POST', '/viajes.php', data);
  },

  actualizarViaje(id, data) {
    return this.request('PUT', '/viajes.php?id=' + id, data);
  },

  eliminarViaje(id) {
    return this.request('DELETE', '/viajes.php?id=' + id);
  },

  getPasajeros(viajeId) {
    return this.request('GET', '/pasajeros.php?viaje_id=' + viajeId);
  },

  buscarPasajeroPorDni(dni) {
    return this.request('GET', '/pasajeros.php?dni=' + encodeURIComponent(dni));
  },

  crearPasajero(data) {
    return this.request('POST', '/pasajeros.php', data);
  },

  actualizarPasajero(id, data) {
    return this.request('PUT', '/pasajeros.php?id=' + id, data);
  },

  actualizarEstadoEmbarquePasajero(id, data) {
    return this.request('PUT', '/pasajeros.php?id=' + id, data);
  },

  eliminarPasajero(id) {
    return this.request('DELETE', '/pasajeros.php?id=' + id);
  },

  getEncomiendas(viajeId) {
    return this.request('GET', '/encomiendas.php?viaje_id=' + viajeId);
  },

  buscarEncomiendaPorDestinatario(nombre) {
    return this.request('GET', '/encomiendas.php?destinatario=' + encodeURIComponent(nombre));
  },

  crearEncomienda(data) {
    return this.request('POST', '/encomiendas.php', data);
  },

  eliminarEncomienda(id) {
    return this.request('DELETE', '/encomiendas.php?id=' + id);
  },

  getEmbarcaciones() {
    return this.request('GET', '/embarcaciones.php');
  },

  crearEmbarcacion(data) {
    return this.request('POST', '/embarcaciones.php', data);
  },

  actualizarEmbarcacion(id, data) {
    return this.request('PUT', '/embarcaciones.php?id=' + id, data);
  },

  eliminarEmbarcacion(id) {
    return this.request('DELETE', '/embarcaciones.php?id=' + id);
  },

  getRutas() {
    return this.request('GET', '/rutas.php');
  },

  crearRuta(data) {
    return this.request('POST', '/rutas.php', data);
  },

  actualizarRuta(id, data) {
    return this.request('PUT', '/rutas.php?id=' + id, data);
  },

  eliminarRuta(id) {
    return this.request('DELETE', '/rutas.php?id=' + id);
  },

  getComunidades() {
    return this.request('GET', '/comunidades.php');
  },

  crearComunidad(data) {
    return this.request('POST', '/comunidades.php', data);
  },

  actualizarComunidad(id, data) {
    return this.request('PUT', '/comunidades.php?id=' + id, data);
  },

  eliminarComunidad(id) {
    return this.request('DELETE', '/comunidades.php?id=' + id);
  },

  getUsuarios() {
    return this.request('GET', '/usuarios.php');
  },

  crearUsuario(data) {
    return this.request('POST', '/usuarios.php', data);
  },

  actualizarUsuario(id, data) {
    return this.request('PUT', '/usuarios.php?id=' + id, data);
  },

  eliminarUsuario(id) {
    return this.request('DELETE', '/usuarios.php?id=' + id);
  },

  buscarPersonaPorDni(dni) {
    return this.request('GET', '/personas.php?dni=' + encodeURIComponent(dni));
  },

  buscarPersonas(q) {
    return this.request('GET', '/personas.php?q=' + encodeURIComponent(q));
  },

  crearPersona(data) {
    return this.request('POST', '/personas.php', data);
  },

  actualizarPersona(id, data) {
    return this.request('PUT', '/personas.php?id=' + id, data);
  },

  sync(acciones) {
    return this.request('POST', '/sync.php', { acciones });
  },

  getConfig() {
    return this.request('GET', '/config.php');
  },

  guardarConfig(clave, valor) {
    return this.request('POST', '/config.php', { clave, valor });
  },

  getReporte(desde = '', hasta = '') {
    const params = new URLSearchParams();
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
    const qs = params.toString();
    return this.request('GET', '/reportes.php' + (qs ? '?' + qs : ''));
  },

  async subirLogo(clave, file) {
    const formData = new FormData();
    formData.append('clave', clave);
    formData.append('archivo', file);
    const res = await fetch(this.base + '/config.php', {
      method: 'POST',
      body: formData
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Error al subir');
    return json;
  }
};
