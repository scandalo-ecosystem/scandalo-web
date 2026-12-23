import { Page, expect, test } from './base';

/** Modo oscuro: el encabezado entra en el celular y las pantallas de Menú usan los colores del tema. */
const API = 'http://localhost:8080';

async function entrar(page: Page) {
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: [
        {
          id: 'n1',
          nombre: 'Restaurante de la Costanera',
          moneda: 'ARS',
          plan: 'BASICO',
          rol: 'DUENO',
        },
      ],
    }),
  );
  await page.route(/:8080\/platos/, (r) =>
    r.fulfill({
      json: r.request().url().includes('margenes')
        ? { menores: [], mayores: [] }
        : { platos: [], total: 0 },
    }),
  );
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/menu');
}

/** El logo tiene una versión para cada fondo, sin recuadro (issue 28). */
const logo = (page: Page) =>
  page.getByRole('img', { name: 'Scandalo', exact: true }).filter({ visible: true });

const desborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('el tema se cambia desde el menú, se recuerda y no desborda', async ({ page }) => {
  await entrar(page);
  await expect(page.getByRole('heading', { name: 'Menú', exact: true })).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);

  await expect(logo(page)).toHaveAttribute('src', 'logo-scandalo.png');

  await page
    .getByRole('button', { name: 'Cambiar a modo oscuro' })
    .filter({ visible: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro');
  await expect(logo(page)).toHaveAttribute('src', 'logo-scandalo-oscuro.png');
  await expect(logo(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  await expect(page.getByRole('button', { name: 'Filtros' })).not.toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  );

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'oscuro');
});
