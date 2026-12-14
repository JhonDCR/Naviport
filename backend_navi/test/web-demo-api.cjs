const assert = require('node:assert/strict');

const base = new URL(process.env.NAVIPORT_DEMO_API ?? 'http://127.0.0.1:3000/api/v1/');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('Las pruebas de demo solo se ejecutan contra una API local.');
}
if (!base.pathname.endsWith('/')) base.pathname += '/';

const emails = {
  admin: 'admin@naviport.com',
  gerente: 'gerente@naviport.com',
  cliente: 'contacto@garyindustries.com',
};

async function request(path, { token, method = 'GET', body } = {}) {
  return fetch(new URL(path, base), {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

async function data(path, options) {
  const response = await request(path, options);
  assert.ok(response.ok, `${options?.method ?? 'GET'} ${path}: HTTP ${response.status}`);
  const envelope = await response.json();
  assert.ok(envelope.success);
  return envelope.data;
}

async function login(role) {
  const response = await data('auth/login', { method: 'POST', body: {
    correo: process.env['NAVIPORT_DEMO_' + role.toUpperCase()] ?? emails[role],
    password: process.env.NAVIPORT_DEMO_PASSWORD ?? 'naviport123',
  } });
  assert.equal(response.usuario.rol, role);
  return response.accessToken;
}

module.exports = { data, login, request };
