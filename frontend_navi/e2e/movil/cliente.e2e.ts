import { expect, test } from '@playwright/test';

/**
 * App móvil en el navegador (`?vista=movil`, viewport de Pixel 7): acceso de prueba → inicio →
 * seguimiento → detalle del envío → Perfil → cerrar sesión con confirmación.
 */
test('cliente móvil: login → seguimiento → detalle → consultas → cerrar sesión', async ({ page }) => {
  await page.goto('/login-movil?vista=movil');
  await page.getByRole('button', { name: 'Entrar como Cliente' }).click();
  await expect(page).toHaveURL(/\/cliente\/inicio/);

  await page.goto('/cliente/seguimiento');
  // La lista muestra el código sin «#», como la referencia; el detalle lo mantiene.
  const envio = page.getByText('CN-9823').first();
  await expect(envio).toBeVisible();
  await envio.click();
  await expect(page).toHaveURL(/\/cliente\/detalle\//);
  await expect(page.getByText('#CN-9823').first()).toBeVisible();

  // Lo que hay que preparar se marca y sigue marcado al volver.
  const primero = page.getByRole('checkbox').first();
  await primero.click();
  await page.reload();
  await expect(page.getByRole('checkbox').first()).toHaveAttribute('aria-checked', 'true');

  await page.goto('/cliente/consultas');
  await expect(page.getByRole('button', { name: 'Nueva consulta' })).toBeVisible();

  const token = await page.evaluate(() => localStorage.getItem('naviport_access_token'));
  expect(token).toBeTruthy();

  await page.goto('/cliente/perfil');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  // Hoja de confirmación: «Mantener sesión» o «Cerrar sesión».
  await expect(page.getByText('¿Cerrar sesión?')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).last().click();

  await expect(page).not.toHaveURL(/\/cliente\//);
  expect(await page.evaluate(() => localStorage.getItem('naviport_access_token'))).toBeNull();
  const perfil = await page.request.get('/api/v1/auth/perfil', { headers: { Authorization: `Bearer ${token}` } });
  expect(perfil.status()).toBe(401);
});
