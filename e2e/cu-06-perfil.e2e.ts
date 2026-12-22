import { Page, Route, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/** CU-06 y SG-7. Mi perfil y baja de la cuenta. */
const API = 'http://localhost:8080';

interface Membresia {
  id: string;
  nombre: string;
  rol: string;
  plan: string;
}

async function abrirCon(page: Page, negocios: Membresia[], ruta = '/perfil') {
  const perfil = {
    nombre: 'Ana Pérez',
    email: 'ana@ejemplo.com',
    foto: null,
    conGoogle: false,
    conContrasena: true,
    recibeResumen: true,
    negocios,
    unicoDuenoDe: negocios.filter((n) => n.rol === 'DUENO').map((n) => n.nombre),
  };
  const bajas: unknown[] = [];
  const json = (route: Route, body: unknown) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${API}/me`, (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      return json(route, { id: 'u1', email: perfil.email, nombre: perfil.nombre });
    }
    if (req.method() === 'PATCH') Object.assign(perfil, req.postDataJSON());
    if (req.method() === 'DELETE') bajas.push(req.postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.route(`${API}/me/perfil`, (route) => json(route, perfil));
  await page.route(`${API}/me/negocios`, (route) => json(route, negocios));
  await page.route(`${API}/me/datos`, (route) => json(route, { correo: perfil.email }));
  await page.route(`${API}/me/contrasena`, (route) => route.fulfill({ status: 204 }));
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({
        tokenAcceso: 'a',
        tokenRenovacion: 'r',
        vence: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    ),
  );
  await page.goto(ruta);
  return bajas;
}

const RESTO = { id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'BASICO' };

test('SG-7: abre el perfil desde el menú, cambia nombre, resumen y contraseña', async ({
  page,
  isMobile,
}) => {
  await abrirCon(page, [RESTO], '/dashboard');
  if (isMobile) await page.getByRole('link', { name: 'Mi perfil' }).click();
  else await page.getByRole('link', { name: 'Ana Pérez' }).click();
  await expect(page.getByRole('heading', { name: 'Mi perfil' })).toBeVisible();

  await page.getByLabel('Nombre', { exact: true }).fill('Ana Gómez');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Guardamos tus cambios.')).toBeVisible();
  if (!isMobile) await expect(page.getByRole('link', { name: 'Ana Gómez' })).toBeVisible();

  await page.getByRole('switch', { name: 'Resumen diario por correo' }).click();
  await page.getByLabel('Contraseña actual').fill('Cocina2026');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('Cocina2027');
  await page.getByLabel('Repetir la nueva contraseña').fill('Cocina2027');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByText('Tu contraseña quedó cambiada.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('switch', { name: 'Resumen diario por correo' })).not.toBeChecked();
  const ancho = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(ancho).toBeLessThanOrEqual(0);
});

test('SG-7: descarga los datos, y el único Dueño no puede eliminar la cuenta', async ({ page }) => {
  await abrirCon(page, [RESTO]);
  const espera = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar mis datos' }).click();
  const descarga = await espera;
  expect(descarga.suggestedFilename()).toBe('scandalo-mis-datos.json');
  expect(JSON.parse(await readFile(await descarga.path(), 'utf8'))).toEqual({
    correo: 'ana@ejemplo.com',
  });

  await expect(page.getByText('Sos el único Dueño de Donato Resto.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar mi cuenta' })).toBeDisabled();
});

test('SG-7: sin negocio llega al perfil desde el alta y elimina la cuenta', async ({ page }) => {
  const bajas = await abrirCon(page, [], '/dashboard');
  await expect(page).toHaveURL(/\/alta-negocio$/);
  await page.getByRole('link', { name: 'Mi perfil' }).click();

  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByText('¿Eliminar tu cuenta?')).toBeVisible();
  const confirmar = ventana.getByRole('button', { name: 'Eliminar mi cuenta' });
  await expect(confirmar).toBeDisabled();
  await ventana.getByRole('button', { name: 'Cancelar' }).click();
  await expect(ventana).toBeHidden();

  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await ventana.getByLabel('Tu correo').fill('ana@ejemplo.com');
  await confirmar.click();
  await expect(page).toHaveURL(/\/ingresar\?eliminada=1$/);
  await expect(page.getByText('Tu cuenta quedó eliminada.')).toBeVisible();
  expect(bajas).toEqual([{ email: 'ana@ejemplo.com' }]);
});
