import { expect, test } from './base';

/** Con la sesión abierta y el servidor caído, la web avisa una vez y no entra en un bucle. */
test('si el servidor falla, avisa y al reintentar entra', async ({ page }) => {
  let pedidos = 0;
  let funciona = false;
  await page.route('http://localhost:8080/**', (route) => {
    pedidos++;
    return route.fulfill({
      status: funciona ? 200 : 500,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: funciona ? '[]' : '{}',
    });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  // Cuenta solo la carga del panel: la puerta de desarrolladores y los negocios.
  pedidos = 0;
  await page.goto('/dashboard');
  await expect(page.getByRole('alert')).toHaveText(
    'No pudimos completar la acción. Intentá nuevamente en unos minutos.',
  );
  await page.waitForTimeout(500);
  expect(pedidos).toBeLessThanOrEqual(3);

  funciona = true;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page).toHaveURL(/\/alta-negocio$/);
});
