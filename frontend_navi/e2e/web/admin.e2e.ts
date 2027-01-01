import { expect, test, type Page } from '@playwright/test';

/**
 * Panel de Administración en la web: inicio con lo que requiere atención, alta de un puerto (primero vacío, para
 * ver el error de cada campo) y filtro de viajes por estado. El puerto nuevo no lo usa ninguna otra prueba.
 */
async function entrarComoAdmin(page: Page): Promise<void> {
  await page.goto('/servicios?acceso=login');
  await page.getByRole('button', { name: 'Entrar como Administrador' }).click();
  await expect(page).toHaveURL(/\/admin\/inicio/);
  await expect(page.getByRole('heading', { name: /Hola, / })).toBeVisible();
}

// Una sola entrada por rol: la API limita /auth/login a 10 por minuto y la suite completa comparte ese límite.
test('admin: inicio, viajes filtrados y alta de un puerto', async ({ page }) => {
  await entrarComoAdmin(page);

  await test.step('el inicio señala el viaje con retraso y abre su ventana; la lista se filtra por estado', async () => {
    await expect(page.getByText('Viaje V-2026-014 con retraso')).toBeVisible();
    await page.getByRole('link', { name: /Revisar viaje/ }).first().click();
    await expect(page).toHaveURL(/\/admin\/viajes/);
    const ventana = page.getByRole('dialog', { name: 'V-2026-014' });
    await expect(ventana).toBeVisible();
    await ventana.getByRole('button', { name: 'Cerrar' }).click();
    await expect(ventana).toBeHidden();
    await page.goto('/admin/viajes?estado=retrasado');

    const filas = page.locator('tbody tr');
    await expect(filas.filter({ hasText: 'V-2026-014' })).toBeVisible();
    await expect(filas.filter({ hasText: 'V-2026-009' })).toHaveCount(0);
    await expect(filas.first()).toContainText('Con retraso');
  });

  await test.step('agrega un puerto después de corregir los campos que faltan', async () => {
    await page.goto('/admin/puertos');
    const buscador = page.getByPlaceholder('Buscar puerto, ciudad o país');
    await expect(buscador).toBeVisible();
    await page.getByRole('button', { name: 'Agregar puerto' }).click();
    const formulario = page.getByRole('dialog', { name: 'Agregar puerto' });

    // Guardar vacío: un mensaje concreto por campo, borde rojo y el foco en el primero.
    await formulario.getByRole('button', { name: 'Agregar puerto' }).click();
    const nombre = formulario.locator('input[name="nombre"]');
    await expect(nombre).toHaveAttribute('aria-invalid', 'true');
    await expect(nombre).toHaveAccessibleDescription('Escribe el nombre.');
    await expect(nombre).toBeFocused();
    await expect(formulario.locator('input[name="pais"]')).toHaveAccessibleDescription('Escribe el país.');
    await expect(formulario.getByText('Completa este campo.')).toHaveCount(0);

    const puerto = `Puerto E2E ${Date.now()}`;
    await nombre.fill(puerto);
    await formulario.locator('input[name="ciudad"]').fill('Manta');
    await formulario.locator('input[name="pais"]').fill('Ecuador');
    await formulario.locator('input[name="longitud"]').fill('-80.72');
    await formulario.locator('input[name="latitud"]').fill('-0.95');
    await expect(formulario.locator('[aria-invalid="true"]')).toHaveCount(0);
    await formulario.getByRole('button', { name: 'Agregar puerto' }).click();

    await expect(page.getByText('Puerto agregado.')).toBeVisible();
    await buscador.fill(puerto);
    await expect(page.locator('tbody tr').filter({ hasText: puerto })).toBeVisible();
  });
});
