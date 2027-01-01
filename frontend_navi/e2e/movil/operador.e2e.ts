import { expect, test, type Page } from '@playwright/test';

/**
 * App del Operador en el navegador (`?vista=movil`, viewport de Pixel 7): inicio con el viaje activo,
 * registrar un hito (primero vacío, para ver el error bajo cada campo), un incidente incompleto que no se envía
 * y Métricas. El hito se guarda como completado, así no cambia el «siguiente paso» que prueba el Cliente.
 */
async function entrarComoOperador(page: Page): Promise<void> {
  await page.goto('/login-movil?vista=movil');
  await page.getByRole('button', { name: 'Entrar como Operador' }).click();
  await expect(page).toHaveURL(/\/operador\/inicio/);
  await expect(page.getByRole('region', { name: 'Viaje activo' })).toBeVisible();
}

// Una sola entrada por rol: la API limita /auth/login a 10 por minuto y la suite completa comparte ese límite.
test('operador: hito, incidente y métricas', async ({ page }) => {
  await entrarComoOperador(page);

  await test.step('registra un hito tras corregir los campos que faltan', async () => {
    await page.getByRole('button', { name: 'Registrar hito' }).click();
    const hoja = page.locator('.timeline-modal');
    await expect(hoja.getByRole('heading', { name: 'Registrar hito' })).toBeVisible();

    // Guardar sin hito ni ubicación: cada campo dice qué le falta (antes era un aviso suelto, de uno en uno).
    await hoja.locator('ion-input#tl-state input').fill('');
    await hoja.getByRole('button', { name: 'Guardar hito' }).click();
    await expect(hoja.getByText('Escribe el hito (3 caracteres o más).')).toBeVisible();
    await expect(hoja.getByText('Escribe la ubicación o terminal.')).toBeVisible();
    await expect(hoja.getByText('Elige un contenedor o escribe su código.')).toBeVisible();
    await hoja.getByRole('group', { name: 'Contenedores sugeridos' }).getByRole('button').first().click();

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
    await page.getByRole('button', { name: 'Incidente', exact: true }).click();
    const hoja = page.locator('.incident-modal');
    await expect(hoja.getByRole('heading', { name: 'Reportar incidente' })).toBeVisible();
    await expect(hoja.getByText('Cargando viajes…')).toBeHidden();

    await hoja.getByRole('radio', { name: 'Alta' }).click();
    await expect(hoja.getByRole('radio', { name: 'Alta' })).toHaveAttribute('aria-checked', 'true');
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

  await test.step('revisa un contenedor de la lista, marca el daño y lo lleva al incidente', async () => {
    await page.goto('/operador/revision');
    await expect(page.getByText(/de \d+ contenedores revisados/).first()).toBeVisible();
    await page.goto('/operador/escaner?codigo=CN-7741');
    await page.getByRole('radio', { name: 'Daño o avería' }).click();
    await page.getByRole('button', { name: 'Puertas' }).click();
    await page.getByRole('button', { name: 'Techo' }).click();
    await page.getByRole('button', { name: 'Guardar inspección' }).click();
    await expect(page.getByRole('heading', { name: 'Inspección registrada' })).toBeVisible();
    await page.getByRole('button', { name: 'Reportar incidente' }).click();
    await expect(page.locator('.incident-modal ion-textarea textarea')).toHaveValue('Daño en: puertas y techo.');

    // Sin foto también queda en la lista de revisados.
    await page.goto('/operador/revision');
    await page.getByRole('button', { name: /Con problemas/ }).click();
    await expect(page.getByRole('button', { name: /CN-7741/ })).toContainText('Avería');
  });

  await test.step('una foto con QR se lee y la X la descarta para escanear otra', async () => {
    await page.goto('/operador/escaner');
    for (let vez = 0; vez < 2; vez++) {
      await page.locator('input[type=file]').last().setInputFiles('e2e/fixtures/qr-cn-9823.png');
      await expect(page.locator('.codigo')).toHaveText('CN-9823');
      await page.getByRole('button', { name: 'Descartar y escanear otro' }).click();
      await expect(page.getByRole('heading', { name: 'Escanea el contenedor' })).toBeVisible();
    }
  });

  await test.step('Métricas muestra los escaneos del periodo, o que aún no hay', async () => {
    await page.goto('/operador/estadisticas');
    await expect(page.getByRole('heading', { name: 'Mis escaneos' })).toBeVisible();
    await page.getByRole('tab', { name: '7 días' }).click();
    await expect(page.getByText(/contenedores? inspeccionados?|Sin escaneos en 7 días/)).toBeVisible();
  });
});
