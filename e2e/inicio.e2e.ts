import { expect, test } from './base';

/** Página pública de presentación (issue 24 de scandalo-web). */
test('la página pública se ve sin ingresar, entra en la pantalla y lleva al registro', async ({
  page,
}) => {
  await page.route('http://localhost:8080/acceso-desarrolladores', (r) =>
    r.fulfill({ json: { activo: false } }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Costos y márgenes');
  for (const tema of ['claro', 'oscuro']) {
    if (tema === 'oscuro') await page.getByRole('button', { name: /Cambiar a modo/ }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.getByRole('link', { name: 'Ver cómo funciona' }).click();
  await expect(page.getByRole('heading', { name: 'Cómo funciona' })).toBeInViewport();

  await page.getByRole('link', { name: 'Registrarse' }).click();
  await expect(page.getByRole('heading', { name: 'Creá tu cuenta' })).toBeVisible();
});

test('con la sesión abierta va directo a la aplicación', async ({ page }) => {
  await page.route('http://localhost:8080/me/negocios', (r) => r.fulfill({ json: [] }));
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/');
  await expect(page).toHaveURL(/\/alta-negocio$/);
});
