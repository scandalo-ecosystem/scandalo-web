import { Page, Route, expect, test } from '@playwright/test';

/** CP-02. Ingreso con Google, con Supabase y el backend simulados (SG-1.2, SG-1.4). */
const API = 'http://localhost:8080';
const AUTH = 'https://*.supabase.co/auth/v1';
const MENSAJE = 'No pudimos ingresar con Google. Intentá nuevamente.';

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(body),
  });

/** Google responde con lo que diga `vuelta`; la cuenta es nueva y todavía no aceptó. */
async function preparar(page: Page, vuelta: string) {
  const estado = { acepto: false, canceladas: 0 };
  await page.route(`${AUTH}/authorize?**`, (route) => {
    const destino = new URL(route.request().url()).searchParams.get('redirect_to')!;
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(destino + vuelta)})</script>`,
    });
  });
  await page.route(`${AUTH}/token?**`, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({
          status: 204,
          headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
        })
      : json(route, { access_token: 'a', refresh_token: 'r', expires_in: 3600 }),
  );
  await page.route(`${API}/me/negocios`, (route) =>
    estado.acepto
      ? json(route, [])
      : json(route, { mensaje: 'x', detalles: ['falta_consentimiento'] }, 403),
  );
  await page.route(`${API}/me/consentimiento`, (route) => {
    const metodo = route.request().method();
    if (metodo === 'GET') return json(route, { email: 'ana@ejemplo.com', pendiente: true });
    if (metodo === 'POST') estado.acepto = true;
    if (metodo === 'DELETE') estado.canceladas++;
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/auth/renovar`, (route) =>
    json(route, { tokenAcceso: 'b', tokenRenovacion: 'r2', vence: '2099-01-01T00:00:00Z' }),
  );
  return estado;
}

async function sinDesborde(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test('CP-02.1: cuenta nueva, pide los documentos y sigue con el alta del negocio', async ({
  page,
}) => {
  await preparar(page, '?code=c');
  await page.goto('/registro');
  await expect(page.getByText('Scandalo toma solo tu nombre')).toBeVisible();
  await sinDesborde(page);
  await page.getByRole('button', { name: 'Continuar con Google' }).click();

  await expect(page.getByRole('heading', { name: 'Un paso más' })).toBeVisible();
  await expect(page.getByText('ana@ejemplo.com')).toBeVisible();
  await sinDesborde(page);
  const continuar = page.getByRole('button', { name: 'Continuar', exact: true });
  await expect(continuar).toBeDisabled();
  await page.getByRole('checkbox').check();
  await continuar.click();
  await expect(page).toHaveURL(/\/alta-negocio$/);
});

test('CP-02.1: al cancelar borra la cuenta y vuelve al ingreso', async ({ page }) => {
  const estado = await preparar(page, '?code=c');
  await page.goto('/ingresar');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  expect(estado.canceladas).toBe(1);
});

for (const vuelta of [
  '?error=access_denied&error_code=access_denied',
  '#error=access_denied&error_code=access_denied',
]) {
  test(`CP-02.2: permiso no concedido (${vuelta[0]})`, async ({ page }) => {
    await preparar(page, vuelta);
    await page.goto('/ingresar');
    await page.getByRole('button', { name: 'Continuar con Google' }).click();
    await expect(page.getByRole('alert')).toHaveText(MENSAJE);
  });
}

test('CP-02.3: falla la conexión', async ({ page }) => {
  await preparar(page, '?code=c');
  await page.route(`${AUTH}/token?**`, (route) => route.abort());
  await page.goto('/ingresar');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page.getByRole('alert')).toHaveText(MENSAJE);
  await sinDesborde(page);
});
