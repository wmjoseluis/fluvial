const Sincronizador = {
  enProgreso: false,

  async iniciar() {
    if (this.enProgreso) return;
    if (!navigator.onLine) return;

    this.enProgreso = true;
    try {
      const pendientes = await OfflineDB.getPendientes();
      if (pendientes.length === 0) {
        this.enProgreso = false;
        return;
      }

      const acciones = pendientes.map(p => ({
        tabla: p.tabla,
        accion: p.accion,
        datos: p.datos,
        local_id: p.id
      }));

      const res = await API.sync(acciones);

      for (const r of (res.resultados || [])) {
        if (r.exito) {
          await OfflineDB.marcarSincronizado(r.local_id, r.id);
        }
      }

      const restantes = await OfflineDB.getPendientes();
      if (restantes.length === 0) {
        await this.actualizarCache();
      }
    } catch (e) {
      console.log('Sync error:', e);
    }
    this.enProgreso = false;
  },

  async actualizarCache() {
    try {
      const viajes = await API.getViajes();
      await OfflineDB.cacheViajes(viajes);

      for (const v of viajes) {
        try {
          const [pasajeros, encomiendas] = await Promise.all([
            API.getPasajeros(v.id),
            API.getEncomiendas(v.id)
          ]);
          await OfflineDB.cachePasajeros(v.id, pasajeros);
          await OfflineDB.cacheEncomiendas(v.id, encomiendas);
        } catch (e) { /* ignore */ }
      }
    } catch (e) {
      console.log('Cache update error:', e);
    }
  }
};

window.addEventListener('online', () => Sincronizador.iniciar());
