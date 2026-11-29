const { data, login } = require('./web-demo-api.cjs');

async function seed() {
  const cliente = await login('cliente');
  const admin = await login('admin');
  const existing = await data('cotizaciones/mias', { token: cliente });
  const examples = [
    { origen: 'Shanghái', destino: 'Guayaquil', tipo: 'refrigerado', cantidad: 2, detalle: 'DEMO NaviPort · Alimentos con cadena de frío.' },
    { origen: 'Miami', destino: 'Guayaquil', tipo: 'seco', cantidad: 1, detalle: 'DEMO NaviPort · Repuestos para mantenimiento.' },
  ];
  for (const [index, example] of examples.entries()) {
    const quote = existing.find(item => item.detalle === example.detalle) ?? await data('cotizaciones', {
      token: cliente, method: 'POST', body: example,
    });
    if (index === 1 && quote.estado === 'pendiente') {
      await data(`cotizaciones/${quote._id}/decision`, { token: admin, method: 'PATCH', body: {
        estado: 'aprobada', mensaje: 'Ejemplo de demo. Tarifa estimada para un contenedor de repuestos.', montoUSD: 2475,
      } });
    }
    process.stdout.write(`Preparada: ${example.origen} → ${example.destino}\n`);
  }
}

seed().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });
