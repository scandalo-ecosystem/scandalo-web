import { Page, expect, test } from './base';

/** CP-10. Armado y envío de un pedido con el backend simulado (CU-14, CU-15, PP-3, PP-4). */
const API = 'http://localhost:8080';
const ENLACE = 'https://wa.me/5491155551234?text=Hola';
const SUR = {
  id: 's',
  razonSocial: 'Lácteos del Sur S.R.L.',
  telefono: '+54 11 5555-1234',
  email: 'pedidos.lacteosdelsur@correo.com',
  observaciones: 'Reparte martes y jueves, antes de las 11 h.',
  activo: true,
};
const fila = (id: string, nombre: string, stock: number | null, extra = {}) => ({
  id,
  nombre,
  unidad: 'KG',
  stock,
  minimo: 10,
  elegido: true,
  cantidad: 12,
  precio: 6330,
  subtotal: 75960,
  ...extra,
});
const INSUMOS = [
  fila('q', 'Queso mozzarella en barra para pizzas y milanesas', 4),
  fila('m', 'Manteca', 1, { cantidad: 9, precio: 1275960.5 }),
  fila('r', 'Ricota', null, { elegido: false, cantidad: null, precio: null }),
];

async function entrar(page: Page, plan: string, correoCaido = false) {
  const enviados: { canal: string; mensaje: string }[] = [];
  let guardado: { items: { ingredienteId: string; cantidad: number }[] } | null = null;
  let estado = 'BORRADOR';
  const mensaje = (d: typeof guardado) =>
    'Hola, Lácteos del Sur S.R.L. Les hacemos el siguiente pedido para Donato:\n\n' +
    d!.items.map((i) => `• ${i.ingredienteId}: ${i.cantidad} kg`).join('\n') +
    '\n\n¡Gracias!';
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({ json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan, rol: 'ENCARGADO' }] }),
  );
  await page.route(/:8080\/alertas/, (r) => r.fulfill({ json: { cantidad: 0 } }));
  await page.route(/:8080\/proveedores/, (r) => {
    const camino = new URL(r.request().url()).pathname;
    if (camino.endsWith('/activos')) return r.fulfill({ json: [{ ...SUR, cuit: '1' }] });
    if (camino.endsWith('/compras')) return r.fulfill({ json: [] });
    const p = { ...SUR, cuit: '30-71234567-1', rubro: null, eliminable: false };
    return r.fulfill({
      json: camino.endsWith('/s')
        ? { ...p, insumos: [], comprobantes: [] }
        : { proveedores: [{ ...p, insumos: 3 }], encontrados: 1, total: 1, activos: 1 },
    });
  });
  // En el contexto: WhatsApp se abre en otra pestaña.
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ body: 'WhatsApp' }));
  await page.route(/:8080\/pedidos/, (r) => {
    const camino = new URL(r.request().url()).pathname;
    const metodo = r.request().method();
    if (camino === '/pedidos' && metodo === 'GET') {
      const p = { id: 'p1', estado, canal: null, fecha: '2026-12-23T12:00:00Z', insumos: 2 };
      return r.fulfill({ json: guardado ? [{ ...p, total: 11559604.5 }] : [] });
    }
    if (camino.endsWith('/sugerido')) {
      return r.fulfill({ json: { proveedor: SUR, insumos: INSUMOS, sinRecibir: null } });
    }
    if (camino.endsWith('/calculo')) {
      const d = r.request().postDataJSON() as typeof guardado;
      return r.fulfill({
        json: {
          subtotales: { q: 75960, m: 11483644.5 },
          total: 11559604.5,
          sinPrecio: 0,
          mensaje: mensaje(d),
        },
      });
    }
    if (camino.endsWith('/enviar')) {
      enviados.push(r.request().postDataJSON() as (typeof enviados)[0]);
      if (correoCaido && enviados.at(-1)!.canal === 'EMAIL') {
        return r.fulfill({
          status: 502,
          json: { mensaje: 'No pudimos enviar el correo. Probá de nuevo o usá WhatsApp.' },
        });
      }
      estado = 'ENVIADO';
      return r.fulfill({ json: { enlace: ENLACE } });
    }
    if (metodo === 'GET') {
      return r.fulfill({
        json: {
          id: 'p1',
          estado,
          canal: estado === 'ENVIADO' ? 'WHATSAPP' : null,
          proveedor: SUR,
          entrega: null,
          pago: null,
          observaciones: null,
          creado: '2026-12-23T12:00:00Z',
          enviado: '2026-12-23T12:00:00Z',
          total: 11559604.5,
          insumos: INSUMOS.slice(0, 2),
          mensaje: mensaje(guardado),
          enlace: ENLACE,
        },
      });
    }
    guardado = r.request().postDataJSON() as typeof guardado;
    return metodo === 'PUT'
      ? r.fulfill({ status: 204 })
      : r.fulfill({ status: 201, json: { id: 'p1' } });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/proveedores?ver=s');
  return enviados;
}

const sinDesborde = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test('CP-10: del proveedor al mensaje de WhatsApp', async ({ page, context, isMobile }, info) => {
  const enviados = await entrar(page, 'AVANZADO');
  await page.getByRole('link', { name: 'Nuevo pedido' }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo pedido' })).toBeVisible();
  await expect(page.getByText('Hola, Lácteos del Sur S.R.L.')).toBeVisible();
  for (const width of isMobile ? [360] : [1440, 1340, 1100, 920]) {
    await page.setViewportSize({ width, height: 900 });
    await sinDesborde(page);
    const pisados = await page.evaluate(() =>
      [...document.querySelectorAll('[role=cell], [role=columnheader]')]
        .filter((c) => c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 0)
        .map((c) => c.textContent?.trim()),
    );
    expect(pisados, `ancho ${width}`).toEqual([]);
    await page.screenshot({ path: info.outputPath(`pedido-${width}.png`), fullPage: true });
  }
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByLabel('A pedir de Queso').fill('15,5');
  await page.getByRole('checkbox', { name: 'Manteca' }).uncheck();
  await expect(page.getByText('• q: 15.5 kg')).toBeVisible();
  const abierta = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  const whatsapp = await abierta;
  await expect(whatsapp).toHaveURL(ENLACE);
  await whatsapp.close();
  await expect(page.getByRole('heading', { name: /Pedido del/ })).toBeVisible();
  await expect(page.getByText('falta que lo mandes desde ahí')).toBeVisible();
  await expect(page).toHaveURL(/\/proveedores\/pedidos\/p1$/);
  expect(enviados[0].canal).toBe('WHATSAPP');
  expect(enviados[0].mensaje).toContain('• q: 15.5 kg\n\n¡Gracias!');
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('enviado.png'), fullPage: true });
  // Con la dirección nueva, recargar trae el mismo pedido.
  await page.reload();
  await expect(page.getByRole('link', { name: 'Abrir WhatsApp de nuevo' })).toBeVisible();
});

test('CP-10.4: si falla el correo, el pedido sigue en borrador', async ({ page }) => {
  await entrar(page, 'AVANZADO', true);
  await page.getByRole('link', { name: 'Nuevo pedido' }).click();
  await page.getByRole('button', { name: 'Enviar por correo' }).click();
  await expect(page.getByText('No pudimos enviar el correo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eliminar borrador' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pedido del 23/12/2026' })).toBeVisible();
});

test('CP-11.3: con el plan básico, «Nuevo pedido» se ve bloqueado', async ({ page }) => {
  await entrar(page, 'BASICO');
  await expect(page.getByRole('button', { name: 'Nuevo pedido' })).toBeDisabled();
  await expect(page.getByText('Esta función es del plan avanzado.')).toBeVisible();
  await sinDesborde(page);
});
