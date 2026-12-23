import { Page, Route, expect, test } from './base';

/** CP-01. Ingreso con correo y contraseña (SG-3, SG-3.1, SG-3.2, SG-9). */
const API = 'http://localhost:8080';
const BLOQUEO = 'Por seguridad, el ingreso quedó bloqueado por 15 minutos.';

interface Simulacion {
  fallidos: number;
  bloqueadoHasta: string | null;
  verificada: boolean;
  reenvios: number;
  salidas: number;
}

/** Backend simulado con la misma regla de SG-3.1 (la contraseña correcta es Cocina2026). */
async function simularBackend(page: Page, s: Simulacion): Promise<void> {
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${API}/auth/ingresar`, async (route) => {
    const { contrasena } = route.request().postDataJSON() as { contrasena: string };
    if (s.bloqueadoHasta && Date.parse(s.bloqueadoHasta) > Date.now()) {
      return json(route, 423, { mensaje: BLOQUEO, detalles: [s.bloqueadoHasta] });
    }
    if (contrasena !== 'Cocina2026') {
      s.fallidos += 1;
      if (s.fallidos >= 5) {
        s.bloqueadoHasta = new Date(Date.now() + 15 * 60_000).toISOString();
        return json(route, 423, { mensaje: BLOQUEO, detalles: [s.bloqueadoHasta] });
      }
      return json(route, 401, { mensaje: 'Correo o contraseña incorrectos.', detalles: [] });
    }
    if (!s.verificada) {
      return json(route, 403, {
        mensaje:
          'Tu cuenta todavía no está verificada. Abrí el correo que te enviamos o pedí uno nuevo.',
        detalles: ['cuenta_sin_verificar'],
      });
    }
    s.fallidos = 0;
    const vence = new Date(Date.now() + 3_600_000).toISOString();
    return json(route, 200, { tokenAcceso: 'acceso', tokenRenovacion: 'renovar', vence });
  });
  await page.route(`${API}/auth/reenviar-verificacion`, (route) => {
    s.reenvios += 1;
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/auth/salir`, (route) => {
    s.salidas += 1;
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/me/negocios`, (route) =>
    json(route, 200, [
      {
        id: 'n1',
        nombre: 'Donato Resto',
        rubro: 'RESTAURANTE',
        cuit: null,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol: 'DUENO',
      },
    ]),
  );
  await page.route(`${API}/me`, (route) =>
    route.request().headers()['authorization'] === 'Bearer acceso'
      ? json(route, 200, { id: '1', email: 'ana@ejemplo.com', nombre: 'Ana Pérez' })
      : json(route, 401, {}),
  );
}

function nueva(verificada = true): Simulacion {
  return { fallidos: 0, bloqueadoHasta: null, verificada, reenvios: 0, salidas: 0 };
}

async function ingresar(page: Page, contrasena: string): Promise<void> {
  await page.getByLabel('Correo electrónico').fill('ana@ejemplo.com');
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

test('CP-01.1 y SG-9: ingresa, la sesión sigue al recargar y se cierra', async ({ page }) => {
  const s = nueva();
  await simularBackend(page, s);
  await page.goto('/ingresar');

  await ingresar(page, 'Cocina2026');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();

  // En la computadora está en el menú; en el celular, en el perfil (Manual 3.6).
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole('link', { name: 'Mi perfil' }).filter({ visible: true }).click();
  }
  await page
    .getByRole('button', { name: 'Cerrar sesión' })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/ingresar$/);
  expect(s.salidas).toBe(1);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('CP-01.2 y CP-01.3: un fallido muestra el mensaje; cuatro y la correcta ingresa', async ({
  page,
}) => {
  const s = nueva();
  await simularBackend(page, s);
  await page.goto('/ingresar');

  await ingresar(page, 'mal');
  await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
  expect(s.fallidos).toBe(1);

  for (let i = 0; i < 3; i++) await ingresar(page, 'mal');
  await expect.poll(() => s.fallidos).toBe(4);
  await ingresar(page, 'Cocina2026');
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(s.fallidos).toBe(0);
});

test('CP-01.4: al quinto fallido bloquea e informa la hora, aun con la clave correcta', async ({
  page,
}) => {
  await simularBackend(page, nueva());
  await page.goto('/ingresar');

  for (let i = 0; i < 5; i++) await ingresar(page, 'mal');
  await expect(page.getByRole('alert')).toContainText(BLOQUEO);
  await expect(page.getByRole('alert')).toContainText(
    /Podés volver a intentar a las \d{2}:\d{2}\./,
  );

  await ingresar(page, 'Cocina2026');
  await expect(page.getByRole('alert')).toContainText(BLOQUEO);
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('CP-01.6: cuenta sin verificar con reenvío del correo', async ({ page }) => {
  const s = nueva(false);
  await simularBackend(page, s);
  await page.goto('/ingresar');

  await ingresar(page, 'Cocina2026');
  await expect(page.getByRole('alert')).toContainText('Tu cuenta todavía no está verificada.');
  await page.getByRole('button', { name: 'Reenviar el correo de verificación' }).click();
  await expect(page.getByText('Te enviamos un correo nuevo.')).toBeVisible();
  expect(s.reenvios).toBe(1);
});
