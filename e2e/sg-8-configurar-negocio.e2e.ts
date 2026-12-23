import { Page, Route, expect, test } from './base';

/** SG-2, SG-7 y SG-8. Configuración del negocio: datos, plan, descarga y eliminación. */
const API = 'http://localhost:8080';
const RESTO = {
  id: 'n1',
  nombre: 'Donato Resto',
  rubro: 'BAR',
  cuit: null,
  moneda: 'ARS',
  rol: 'DUENO',
  plan: 'AVANZADO',
};
const BAR = { ...RESTO, id: 'n2', nombre: 'Donato Bar', plan: 'BASICO' };

const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, json: body });

async function abrir(page: Page, negocios: object[], ruta = '/negocio/datos'): Promise<string[]> {
  const pedidos: string[] = [];
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@x.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) => json(r, negocios));
  await page.route(`${API}/negocios/n1**`, (r) => responder(r));
  await page.route(`${API}/negocios/n1/**`, (r) => responder(r));
  function responder(r: Route) {
    const req = r.request();
    const camino = new URL(req.url()).pathname.replace('/negocios/n1', '');
    if (camino === '/usuarios')
      return json(r, {
        personas: [
          { id: 'u1', nombre: 'Ana', email: 'a@x.com', rol: 'DUENO', vos: true },
          { id: 'u2', nombre: 'Laura Gómez', email: 'l@x.com', rol: 'ENCARGADO', vos: false },
        ],
        invitaciones: [{ id: 'i1', email: 'pablo@x.com', rol: 'COCINERO', dias: 3 }],
        ocupados: 3,
        maximo: 5,
      });
    if (camino === '/descarga')
      return r.fulfill({ contentType: 'application/zip', body: Buffer.from('PK') });
    pedidos.push(`${req.method()} ${camino} ${req.postData()}`);
    return r.fulfill({ status: 204 });
  }
  await page.goto('/terminos');
  await page.evaluate(() => {
    localStorage.setItem('scandalo.negocio', 'n1');
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({
        tokenAcceso: 'a',
        tokenRenovacion: 'r',
        vence: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    );
  });
  await page.goto(ruta);
  return pedidos;
}

test('SG-2: cambia los datos y avisa que la moneda no convierte los precios', async ({ page }) => {
  const pedidos = await abrir(page, [RESTO], '/negocio');
  await expect(page).toHaveURL(/\/negocio\/datos$/);
  const cuit = page.getByLabel('CUIT (opcional)');
  await cuit.fill('30-71234567-9');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('El CUIT no es válido. Revisá los 11 números.')).toBeVisible();
  expect(pedidos).toEqual([]);

  await cuit.fill('30-71234567-1');
  await page.getByLabel('Nombre del negocio *').fill('Donato Centro');
  await page.getByLabel('Moneda', { exact: true }).selectOption('USD');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('dialog')).toContainText('no se convierten');
  await page.getByRole('button', { name: 'Cambiar la moneda' }).click();
  await expect(page.getByRole('status')).toHaveText('Guardamos los cambios.');
  await expect(page.getByText('Donato Centro · los datos del negocio')).toBeVisible();
  expect(pedidos).toEqual([
    'PUT  {"nombre":"Donato Centro","rubro":"BAR","cuit":"30-71234567-1","moneda":"USD"}',
  ]);
});

test('SG-8: al pasar al básico nombra a quienes pierden el acceso', async ({ page }) => {
  const pedidos = await abrir(page, [RESTO], '/negocio/plan');
  await page.getByRole('button', { name: 'Pasar al plan básico' }).click();
  const ventana = page.getByRole('dialog');
  await expect(ventana).toContainText('Laura Gómez');
  await expect(ventana).toContainText('pablo@x.com');
  await ventana.getByRole('button', { name: 'Pasar al plan básico' }).click();
  await expect(page.getByRole('status')).toContainText('ahora tiene el plan básico');
  expect(pedidos).toEqual(['PUT /plan {"plan":"BASICO","quitar":["u2","i1"]}']);

  // CP-11.3
  await page.getByRole('link', { name: 'Usuarios', exact: true }).click();
  await expect(page.getByRole('note')).toContainText('Esta función es del plan avanzado');
});

test('SG-7: descarga la información y elimina escribiendo el nombre', async ({ page }) => {
  const pedidos = await abrir(page, [RESTO, BAR]);
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar la información' }).click();
  expect((await descarga).suggestedFilename()).toBe('Scandalo - Donato Resto.zip');

  await page.getByRole('button', { name: 'Eliminar el negocio' }).click();
  const boton = page.getByRole('button', { name: 'Eliminar para siempre' });
  await page.getByRole('dialog').getByLabel('Nombre del negocio').fill('Donato');
  await expect(boton).toBeDisabled();
  await page.getByRole('dialog').getByLabel('Nombre del negocio').fill('Donato Resto');
  await boton.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Resumen financiero de Donato Bar')).toBeVisible();
  expect(pedidos).toEqual(['DELETE  {"nombre":"Donato Resto"}']);
});

test('SG-7: si era el único negocio, llega al alta', async ({ page }) => {
  await abrir(page, [RESTO]);
  await page.getByRole('button', { name: 'Eliminar el negocio' }).click();
  await page.getByRole('dialog').getByLabel('Nombre del negocio').fill('Donato Resto');
  await page.getByRole('button', { name: 'Eliminar para siempre' }).click();
  await expect(page.getByRole('heading', { name: 'Contanos de tu negocio' })).toBeVisible();
});

test('el Encargado no entra', async ({ page }) => {
  await abrir(page, [{ ...RESTO, rol: 'ENCARGADO' }], '/negocio/plan');
  await expect(page).toHaveURL(/\/menu$/);
});

for (const ruta of ['datos', 'plan']) {
  test(`«${ruta}» se ve entera, sin desplazarse de costado`, async ({ page }) => {
    await abrir(page, [RESTO], `/negocio/${ruta}`);
    await expect(page.getByRole('heading', { name: 'Configuración del negocio' })).toBeVisible();
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
  });
}
