import { expect, test } from '@playwright/test';

/** Al encoger la ventana hasta el ancho de una tablet se pasa a la app, sin cuenta; al ensancharla vuelve el sitio. */
test('la página principal pasa a la app móvil al llegar al tamaño de una tablet', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/servicios/);
  await page.setViewportSize({ width: 900, height: 860 });
  await expect(page.locator('#hero-title')).toBeVisible();
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page).toHaveURL(/\/introduccion/);
  await page.setViewportSize({ width: 1366, height: 860 });
  await expect(page).toHaveURL(/\/servicios/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page).toHaveURL(/\/introduccion/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/introduccion/);
});
