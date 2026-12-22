import { expect, test, type Page } from '@playwright/test';

/**
 * App del Operador en el navegador (`?vista=movil`, viewport de Pixel 7): inicio con el viaje en operación,
 * registrar un hito (primero vacío, para ver el error bajo cada campo), un incidente incompleto que no se envía
 * y Métricas. El hito se guarda como completado, así no cambia el «siguiente paso» que prueba el Cliente.
 */
async function entrarComoOperador(page: Page): Promise<void> {
  await page.goto('/login-movil?vista=movil');
  await page.getByRole('button', { name: 'Entrar como Operador' }).click();
  await expect(page).toHaveURL(/\/operador\/inicio/);
  await expect(page.getByRole('region', { name: 'Viaje en operación' })).toBeVisible();
}

// Una sola entrada por rol: la API limita /auth/login a 10 por minuto y la suite completa comparte ese límite.
test('operador: hito, incidente y métricas', async ({ page }) => {
  await entrarComoOperador(page);

  await test.step('registra un hito tras corregir los campos que faltan', async () => {
    await page.locator('.op-actions button').filter({ hasText: 'Registrar hito' }).click();
    const hoja = page.locator('.timeline-modal');
    await expect(hoja.getByRole('heading', { name: 'Registrar hito' })).toBeVisible();

    // Guardar sin hito ni ubicación: cada campo dice qué le falta (antes era un aviso suelto, de uno en uno).
    await hoja.locator('ion-input#tl-state input').fill('');
    await hoja.getByRole('button', { name: 'Guardar hito' }).click();
    await expect(hoja.getByText('Escribe el hito (3 caracteres o más).')).toBeVisible();
    await expect(hoja.getByText('Escribe la ubicación o terminal.')).toBeVisible();

    // Un hito frecuente rellena el campo y su error desaparece al momento.
    await hoja.getByRole('button', { name: 'En aduana de destino' }).click();
    await expect(hoja.getByText('Escribe el hito (3 caracteres o más).')).toBeHidden();
    await hoja.locator('ion-input#tl-location input').fill('Puerto Marítimo de Guayaquil (ECU)');
    await expect(hoja.locator('.m-field-error')).toHaveCount(0);

    await hoja.getByRole('button', { name: 'Guardar hito' }).click();
    await expect(page.getByText(/Hito "En aduana de destino" registrado en #CN-/)).toBeVisible();
    await expect(hoja).toBeHidden();
  });

  await test.step('un incidente sin descripción no se envía y cerrar pide confirmación', async () => {
    await page.locator('.op-actions button').filter({ hasText: 'Incidente' }).click();
    const hoja = page.locator('.incident-modal');
    await expect(hoja.getByRole('heading', { name: 'Reportar incidente' })).toBeVisible();
    await expect(hoja.getByText('Cargando viajes…')).toBeHidden();

    await hoja.locator('ion-textarea textarea').fill('Roto');
    await hoja.getByRole('button', { name: 'Registrar incidente' }).click();
    await expect(hoja.getByText('Describe qué pasó (10 caracteres o más).')).toBeVisible();
    await expect(hoja).toBeVisible();

    // Hay algo escrito: la × pregunta antes de descartarlo.
    await hoja.getByRole('button', { name: 'Cerrar reporte de incidente' }).click();
    await expect(page.getByText('¿Descartar el reporte?')).toBeVisible();
    await page.getByRole('button', { name: 'Descartar', exact: true }).click();
    await expect(hoja).toBeHidden();
  });

  await test.step('Métricas muestra los escaneos y el porcentaje con su espacio', async () => {
    await page.goto('/operador/estadisticas');
    await expect(page.getByRole('heading', { name: 'Mis escaneos' })).toBeVisible();
    await expect(page.getByText('contenedores inspeccionados')).toBeVisible();
    await expect(page.locator('dt', { hasText: 'Éxito' }).locator('+ dd')).toHaveText(/^(\d+ %|—)$/);
  });
});
