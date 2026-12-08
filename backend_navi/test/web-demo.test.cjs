const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { data, login, request } = require('./web-demo-api.cjs');

test('NaviPort web, flujos conectados a MongoDB y Redis', async context => {
  const [admin, gerente, cliente] = await Promise.all(['admin', 'gerente', 'cliente'].map(login));
  const as = (token, method = 'GET', body) => ({ token, method, body });
  const run = Date.now();

  await context.test('Admin publica un panel visible desde Gerencia', async () => {
    const original = await data('paneles/borradores', as(admin));
    const id = randomUUID();
    const board = { id, name: 'QA verificación ' + run, template: 'empty', widgets: [{
      id: randomUUID(), kind: 'kpi', metric: 'trips', period: 'all', color: '#005cff', width: 4, height: 'normal',
    }] };
    await data('paneles/borradores', as(admin, 'PUT', { boards: [...original.boards, board], active: id }));
    try {
      await data(`paneles/${id}/publicacion`, as(admin, 'PUT', { recipient: '*' }));
      const assigned = await data('paneles/asignados', as(gerente));
      assert.deepEqual(assigned.find(item => item.id === id), board);
      assert.equal((await request('paneles/borradores', as(gerente))).status, 403);
    } finally {
      // An account without a prior layout keeps a neutral draft so the publication can be removed.
      const restore = original.boards.length ? original : { boards: [{ ...board, id: randomUUID(), name: 'Operación' }] };
      await data('paneles/borradores', as(admin, 'PUT', { ...restore, active: restore.active ?? restore.boards[0].id }));
    }
  });

  await context.test('Viaje tardío, auditoría, atención y reportes con el mismo rango', async () => {
    const [ships, ports, current] = await Promise.all([
      data('buques', as(admin)), data('puertos', as(admin)), data('alertas-web/eventos', as(gerente)),
    ]);
    const codigo = 'V-QA-DEMO-' + run;
    const trip = await data('viajes', as(admin, 'POST', {
      codigo, buqueId: ships[0]._id, origenId: ports[0]._id, destinoId: ports[1]._id,
      fechaSalida: '2037-06-01T04:59:59Z', fechaLlegadaEstimada: '2037-06-08T05:00:00Z',
      estado: 'retrasado', toneladas: 10, ingresosEstimadosUSD: 875,
    }));
    try {
      const timeline = await data('alertas-web/eventos?desde=' + current.cursor, as(gerente));
      assert.ok(timeline.events.some(item => item.reference === 'viaje_retrasado:' + codigo));
      const alerts = await data('alertas-web', as(gerente));
      const alert = alerts.find(item => item.reference === 'viaje_retrasado:' + codigo);
      assert.equal(alert.estado ?? alert.state, 'nueva');
      const path = `alertas-web/${alert._id}/estado`;
      await data(path, as(gerente, 'PATCH', { estado: 'en_atencion' }));
      const resolved = await data(path, as(gerente, 'PATCH', { estado: 'resuelta' }));
      assert.deepEqual(resolved.history.map(entry => entry.state), ['nueva', 'en_atencion', 'resuelta']);
      const history = await data('auth/auditoria?limite=200', as(admin));
      assert.ok(history.some(item => item.accion === 'CREAR_VIAJES' && item.entidadId === trip._id));
      const query = '?desde=2037-05-31&hasta=2037-05-31';
      const report = await data('kpis/reportes/rango' + query, as(gerente));
      const csv = await data('kpis/reportes/rango/exportar-csv' + query, as(gerente));
      assert.equal(report.periodo, 'rango');
      assert.ok(report.ingresosUSD >= 875);
      assert.ok(csv.csvContent.includes(codigo));
    } finally {
      await data('viajes/' + trip._id, as(admin, 'DELETE'));
    }
  });

  await context.test('Cliente solicita cotización, recibe el aviso y ve la decisión', async () => {
    const payload = { origen: 'Miami', destino: 'Guayaquil', tipo: 'seco', cantidad: 1, detalle: 'QA automatizado ' + run };
    const quote = await data('cotizaciones', as(cliente, 'POST', payload));
    assert.equal(quote.estado, 'pendiente');
    const path = `cotizaciones/${quote._id}/decision`;
    assert.equal((await request(path, as(cliente, 'PATCH', { estado: 'rechazada', mensaje: 'QA' }))).status, 403);
    const decision = { estado: 'aprobada', mensaje: 'Cotización de prueba local', montoUSD: 1250 };
    await data(path, as(admin, 'PATCH', decision));
    await data(path, as(admin, 'PATCH', decision));

    assert.equal(
      (await request(`cotizaciones/${quote._id}/pago-simulado`, as(cliente, 'POST', { resultado: 'aprobado' }))).status,
      409,
    );
    assert.equal(
      (await request(`cotizaciones/${quote._id}/comprobante-simulado`, as(cliente))).status,
      404,
    );
    assert.equal(
      (await request(`cotizaciones/${quote._id}/aceptar`, as(admin, 'PATCH', {}))).status,
      403,
    );
    const accepted = await data(`cotizaciones/${quote._id}/aceptar`, as(cliente, 'PATCH', {}));
    assert.ok(accepted.aceptadaEn);

    const declined = await data(
      `cotizaciones/${quote._id}/pago-simulado`,
      as(cliente, 'POST', { resultado: 'rechazado' }),
    );
    assert.equal(declined.pagoSimulado.estado, 'rechazado');
    assert.equal(
      (await request(`cotizaciones/${quote._id}/comprobante-simulado`, as(cliente))).status,
      404,
    );
    const paid = await data(
      `cotizaciones/${quote._id}/pago-simulado`,
      as(cliente, 'POST', { resultado: 'aprobado' }),
    );
    assert.equal(paid.pagoSimulado.estado, 'aprobado');
    assert.equal(paid.pagoSimulado.simulado, true);
    assert.equal(paid.intentosPagoSimulados.length, 2);

    const repeatedPayment = await data(
      `cotizaciones/${quote._id}/pago-simulado`,
      as(cliente, 'POST', { resultado: 'aprobado' }),
    );
    assert.equal(repeatedPayment.pagoSimulado.referencia, paid.pagoSimulado.referencia);
    const receipt = await data(
      `cotizaciones/${quote._id}/comprobante-simulado`,
      as(cliente),
    );
    assert.equal(receipt.simulado, true);
    assert.equal(receipt.numero, paid.comprobanteSimulado.numero);
    assert.match(receipt.aviso, /No es una factura fiscal/);

    const [mine, notices] = await Promise.all([
      data('cotizaciones/mias', as(cliente)), data('cargas/notificaciones', as(cliente)),
    ]);
    assert.equal(mine.find(item => item._id === quote._id)?.montoUSD, 1250);
    const inbox = await data('cotizaciones', as(admin));
    assert.equal(inbox.find(item => item._id === quote._id)?.pagoSimulado.estado, 'aprobado');
    assert.equal(notices.filter(item => item.id === quote._id && item.titulo === 'Cotización aprobada').length, 1);
  });
});
