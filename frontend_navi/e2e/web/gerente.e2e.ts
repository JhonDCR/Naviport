import { expect, test, type Page } from '@playwright/test';

/**
 * Panel de Gerencia en la web: el inicio usa los mismos nombres de estado que el Cliente, Alertas lista el viaje
 * con retraso y el formulario de cargas señala cada campo que falta. No guarda nada: no cambia lo que prueban
 * los demás roles.
 */
async function entrarComoGerente(page: Page): Promise<void> {
  await page.goto('/servicios?acceso=login');
  await page.getByRole('button', { name: 'Entrar como Gerente' }).click();
  await expect(page).toHaveURL(/\/gerente\/inicio/);
  await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
}

// Una sola entrada por rol: la API limita /auth/login a 10 por minuto y la suite completa comparte ese límite.
test('gerente: estados, alertas y formulario de cargas', async ({ page }) => {
  await entrarComoGerente(page);

  await test.step('el inicio y Alertas dicen «con retraso», como el Cliente', async () => {
    await expect(page.getByText('Puntualidad')).toBeVisible();
    await expect(page.getByText('Viaje V-2026-014 con retraso').first()).toBeVisible();
    await expect(page.getByText('Con retraso').first()).toBeVisible();
    // Ningún estado se muestra con el nombre viejo ni con el valor crudo de la API.
    await expect(page.getByText(/^Retrasados?$|^Demorados?$|^retrasado$/)).toHaveCount(0);

    await page.getByRole('link', { name: /^Alertas/ }).first().click();
    await expect(page).toHaveURL(/\/gerente\/alertas/);
    await page.getByRole('button', { name: /Viaje V-2026-014 con retraso/ }).click();
    const alerta = page.getByRole('dialog', { name: /V-2026-014/ });
    await expect(alerta.getByRole('button', { name: 'Atender' })).toBeVisible();
  });

  await test.step('el mapa en vivo lista la flota y abre la ventana de un buque', async () => {
    await page.goto('/gerente/mapa');
    await page.getByRole('button', { name: /Pacific Star II.*Con retraso/ }).first().click();
    await expect(page).toHaveURL(/buque=V-2026-014/);
    const ficha = page.getByRole('complementary', { name: 'Datos del buque' });
    await expect(ficha.getByRole('heading', { name: 'Pacific Star II' })).toBeVisible();
    await expect(ficha.getByText(/Llegaría a Guayaquil/)).toBeVisible();
    await ficha.getByRole('button', { name: 'Cerrar' }).click();
    await expect(ficha).toBeHidden();
  });

  await test.step('el formulario de cargas marca cada campo que falta y lleva el foco al primero', async () => {
    await page.goto('/gerente/cargas');
    await page.getByRole('button', { name: 'Nueva carga' }).click();
    const formulario = page.getByRole('dialog', { name: 'Nueva carga' });
    await expect(formulario).toBeVisible();

    await formulario.getByRole('button', { name: 'Crear carga' }).click();
    const viaje = formulario.getByRole('combobox', { name: 'Viaje' });
    await expect(viaje).toHaveAttribute('aria-invalid', 'true');
    await expect(viaje).toHaveAccessibleDescription('Elige el viaje.');
    await expect(viaje).toBeFocused();
    await expect(formulario.getByRole('spinbutton', { name: 'Peso (t)' })).toHaveAccessibleDescription('Escribe el peso en toneladas.');

    // Elegir el viaje quita su error sin tocar los demás.
    await viaje.selectOption({ index: 1 });
    await expect(viaje).not.toHaveAttribute('aria-invalid', 'true');
    await expect(formulario.getByRole('spinbutton', { name: 'Peso (t)' })).toHaveAttribute('aria-invalid', 'true');

    await formulario.getByRole('button', { name: 'Descartar' }).click();
    await expect(formulario).toBeHidden();
  });
});
