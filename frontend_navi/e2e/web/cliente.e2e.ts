import { expect, test, type Page } from '@playwright/test';

/**
 * Portal del cliente en la web: acceso de prueba → envíos → detalle → cierre de sesión, y qué pasa
 * cuando la sesión se revoca en el servidor. Usa el botón «Entrar como Cliente» del build de desarrollo,
 * así la prueba no guarda credenciales.
 */

async function entrarComoCliente(page: Page): Promise<void> {
  await page.goto('/servicios?acceso=login');
  await page.getByRole('button', { name: 'Entrar como Cliente' }).click();
  await expect(page).toHaveURL(/\/portal-cliente$/);
  await expect(page.getByRole('heading', { name: /Hola, / })).toBeVisible();
}

async function tokenWeb(page: Page): Promise<string> {
  const token = await page.evaluate(() => {
    const crudo = sessionStorage.getItem('naviport.client-session');
    return crudo ? (JSON.parse(crudo) as { accessToken?: string }).accessToken ?? null : null;
  });
  expect(token, 'la sesión web guarda el token del cliente').toBeTruthy();
  return token!;
}

test('cliente: login → envíos → detalle → cerrar sesión', async ({ page }) => {
  await entrarComoCliente(page);

  await page.getByRole('link', { name: 'Envíos', exact: true }).click();
  await expect(page).toHaveURL(/\/portal-cliente\/envios/);
  await page.getByRole('button', { name: 'Ver detalles de #CN-9823' }).click();
  const resumen = page.getByRole('dialog', { name: /#CN-9823/ });
  await expect(resumen).toBeVisible();

  await resumen.getByRole('link', { name: 'Ver seguimiento completo' }).click();
  await expect(page).toHaveURL(/\/portal-cliente\/envios\/[a-f0-9]{24}/);
  await expect(page.getByRole('heading', { name: /#CN-9823/ }).first()).toBeVisible();
  await expect(page.getByRole('main').getByText(/Shanghai/).first()).toBeVisible();

  const token = await tokenWeb(page);
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  const confirmar = page.getByRole('dialog', { name: '¿Cerrar sesión?' });
  await expect(confirmar).toBeVisible();
  await confirmar.getByRole('button', { name: 'Cerrar sesión' }).click();

  await expect(page).not.toHaveURL(/\/portal-cliente/);
  expect(await page.evaluate(() => sessionStorage.getItem('naviport.client-session'))).toBeNull();

  // El token quedó revocado en el servidor, no solo borrado en el navegador.
  const perfil = await page.request.get('/api/v1/auth/perfil', { headers: { Authorization: `Bearer ${token}` } });
  expect(perfil.status()).toBe(401);

  // Sin sesión, el portal manda al acceso y recuerda a dónde quería ir.
  await page.goto('/portal-cliente/envios');
  await expect(page).toHaveURL(/acceso=login.*destino=%2Fportal-cliente%2Fenvios/);
});

test('cliente: solicita una cotización y la ve en revisión', async ({ page }) => {
  await entrarComoCliente(page);
  await page.getByRole('link', { name: 'Cotizaciones', exact: true }).click();
  await page.getByRole('button', { name: 'Solicitar cotización' }).first().click();

  const formulario = page.getByRole('dialog', { name: 'Solicitar cotización' });
  // Por rol y nombre accesible: el error se anuncia como descripción, no forma parte del nombre del campo.
  const origen = formulario.getByRole('combobox', { name: 'Origen', exact: true });
  const peso = formulario.getByRole('spinbutton', { name: 'Peso total estimado (t)' });

  // Enviar vacío marca cada campo con su error y lleva el foco al primero.
  await formulario.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(origen).toHaveAttribute('aria-invalid', 'true');
  await expect(origen).toHaveAccessibleDescription('Escribe el puerto de origen.');
  await expect(origen).toBeFocused();
  await expect(peso).toHaveAccessibleDescription('Indica el peso total en toneladas.');

  const detalle = `E2E ${Date.now()}`;
  await origen.fill('Miami');
  await formulario.getByRole('combobox', { name: 'Destino', exact: true }).fill('Guayaquil');
  await formulario.getByRole('spinbutton', { name: 'Contenedores', exact: true }).fill('2');
  await peso.fill('20');
  await formulario.getByRole('textbox', { name: 'Productos', exact: true }).fill('Repuestos de maquinaria');
  await formulario.getByLabel(/Requisitos especiales/).fill(detalle);
  await expect(origen).not.toHaveAttribute('aria-invalid', 'true');
  await formulario.getByRole('button', { name: 'Enviar solicitud' }).click();

  await expect(page.getByText('Solicitud enviada. Puedes seguir su estado aquí.')).toBeVisible();
  const fila = page.locator('article, li, [role="row"], .quote').filter({ hasText: 'Miami → Guayaquil' }).first();
  await expect(fila).toBeVisible();
  await expect(fila).toContainText('2 contenedores');
  await expect(fila).toContainText('En revisión');
});

test('cliente: una sesión revocada en el servidor vuelve al acceso', async ({ page }) => {
  await entrarComoCliente(page);
  const token = await tokenWeb(page);

  // Otra pestaña o un administrador cierra la sesión: aquí, el logout directo contra la API.
  const salida = await page.request.post('/api/v1/auth/logout', { headers: { Authorization: `Bearer ${token}` } });
  expect(salida.ok()).toBeTruthy();

  await page.reload();
  await expect(page).toHaveURL(/acceso=login/);
  await expect(page.getByRole('heading', { name: 'Accede a tu cuenta' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('naviport.client-session'))).toBeNull();
});
