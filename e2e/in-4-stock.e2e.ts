import { Page, expect, sinGasto, test } from './base';

/** IN-4, ID-5, AN-1 y AN-2. Stock: lista, movimientos, compra repetida, alerta y anulación, con el backend simulado. */
const API = 'http://localhost:8080';
const FECHA = '2026-12-20T15:00:00Z';
const QUESO = {
  id: 'queso',
  nombre: 'Queso mozzarella en barra',
  categoria: 'LACTEOS',
  unidad: 'KG',
  precio: 101234.56,
  actualizado: FECHA,
  unidadFija: true,
  stockMinimo: 10,
  stockDeseado: 20,
  variacion: 12.5,
  evolucion: [5626, 6330],
  stock: { cantidad: 1234.567, movido: FECHA, bajo: true },
};
const SAL = {
  ...QUESO,
  id: 'sal',
  nombre: 'Sal',
  stock: { cantidad: -2, movido: FECHA, bajo: true },
};
const ACEITE = { ...QUESO, id: 'aceite', nombre: 'Aceite', unidadFija: false, stock: null };
const FACTURA = {
  tipo: 'FACTURA',
  origen: 'MANUAL',
  cargado: FECHA,
  proveedorId: 'p1',
  proveedorLeido: null,
  cuitLeido: null,
  inactivo: null,
  numero: 'F-1',
  fecha: '2026-12-20',
  total: 5000,
  impuestos: null,
  dudas: [],
  repetido: null,
  items: [
    {
      descripcion: 'Queso',
      cantidad: 5,
      unidad: 'KG',
      precio: 1000,
      subtotal: 5000,
      dudoso: false,
      excluido: false,
      ingredienteId: 'queso',
      sugerido: null,
    },
  ],
  insumos: [{ id: 'queso', nombre: 'Queso', unidad: 'KG', precio: 900, ultimaFactura: null }],
  aMano: true,
};

async function entrar(page: Page, camino: string, plan = 'AVANZADO', rol = 'DUENO') {
  const enviados: Record<string, unknown>[] = [];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({ json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan, rol }] }),
  );
  await page.route(`${API}/platos/afectados`, (r) =>
    r.fulfill({ json: { total: 0, nombres: [] } }),
  );
  await page.route(`${API}/proveedores/activos`, (r) =>
    r.fulfill({ json: [{ id: 'p1', razonSocial: 'Mayorista Central', cuit: '30-71234567-1' }] }),
  );
  await page.route(/:8080\/ingredientes/, (r) => {
    const url = new URL(r.request().url());
    if (r.request().method() === 'PUT') {
      enviados.push(r.request().postDataJSON());
      return r.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith('/categorias')) return r.fulfill({ json: [] });
    if (url.pathname.endsWith('/resumen')) return r.abort();
    if (url.pathname.endsWith('/historial')) {
      return r.fulfill({ json: { ...QUESO, renglones: [], total: 0, puntos: [] } });
    }
    if (url.pathname.endsWith('/movimientos')) {
      const comprobante = {
        id: 'c1',
        tipo: 'FACTURA',
        numero: '0003-00012345',
        proveedor: 'Distribuidora Mayorista Central de Alimentos S.A.',
      };
      const base = { fecha: FECHA, motivo: null, usuario: 'Ana', comprobante };
      return r.fulfill({
        json: {
          unidad: 'KG',
          minimo: plan === 'AVANZADO' ? 2000 : null,
          stock: { ...QUESO.stock, bajo: plan === 'AVANZADO' },
          total: 2,
          movimientos: [
            { ...base, tipo: 'ENTRADA_COMPRA', cantidad: 5, resultante: 1234.567 },
            {
              ...base,
              tipo: 'AJUSTE_RECUENTO',
              cantidad: 1229.567,
              resultante: 1229.567,
              motivo: 'Stock inicial',
              comprobante: null,
            },
          ],
        },
      });
    }
    const sinPrecios = ({ id, nombre, categoria, unidad, stock }: typeof SAL) => ({
      id,
      nombre,
      categoria,
      unidad,
      stock,
    });
    const todos = [ACEITE, QUESO, SAL].filter((i) => !url.searchParams.has('bajo') || i.stock);
    const insumos = rol === 'COCINERO' ? todos.map((i) => sinPrecios(i as typeof SAL)) : todos;
    return r.fulfill({ json: { insumos, total: insumos.length, conStock: true } });
  });
  await page.route(`${API}/ajustes`, (r) => {
    const datos = r.request().postDataJSON() as Record<string, unknown>;
    enviados.push(datos);
    // La primera vez, el stock cambió mientras tanto.
    return datos['stockVisto'] === 1234.567
      ? r.fulfill({
          status: 409,
          json: {
            mensaje: 'El stock cambió mientras tanto. Revisá la cantidad y guardá de nuevo.',
            detalles: ['stockVisto', '3.000'],
          },
        })
      : r.fulfill({ json: { stock: -2, cambio: -5 } });
  });
  await page.route(/:8080\/comprobantes/, (r) => {
    const que = new URL(r.request().url()).pathname.replace('/comprobantes/c1', '');
    if (que === '/confirmar') {
      const datos = r.request().postDataJSON() as Record<string, unknown>;
      enviados.push(datos);
      return 'yaEntro' in datos
        ? r.fulfill({ status: 204 })
        : r.fulfill({
            status: 409,
            json: {
              mensaje: '¿Esta mercadería ya entró con el remito R-0001 del 19/12/2026?',
              detalles: ['yaEntro'],
            },
          });
    }
    if (que === '/detalle') {
      const firma = { nombre: 'Ana', momento: FECHA };
      const stock = { insumoId: 'queso', insumo: 'Queso mozzarella', unidad: 'KG' };
      return r.fulfill({
        json: {
          ...FACTURA,
          estado: 'CONFIRMADO',
          proveedor: 'Mayorista Central',
          cuit: '30-71234567-1',
          confirmado: firma,
          anulado: null,
          items: [{ ...FACTURA.items[0], insumo: 'Queso mozzarella' }],
          precios: [],
          stock: [{ ...stock, sumado: 5, vigente: 12, alAnular: 7 }],
        },
      });
    }
    if (que === '') return r.fulfill({ json: FACTURA });
    return r.fulfill({ json: { comprobantes: [], encontrados: 0 } });
  });
  await sinGasto(page);
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto(camino);
  return enviados;
}

const sinDesborde = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test('IN-4: la lista muestra el stock, filtra los bajos y carga el inicial', async ({
  page,
  isMobile,
}, info) => {
  const enviados = await entrar(page, '/insumos');
  const fila = (nombre: string) => page.getByRole('row', { name: new RegExp(nombre) });
  await expect(fila('Queso')).toContainText(/1\.234,567\skg\s+Stock bajo/);
  await expect(fila('Sal')).toContainText('Revisá el stock: quedó en negativo.');
  await expect(fila('Aceite')).toContainText('Sin registrar');
  for (const width of isMobile ? [360] : [1440, 1360, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await sinDesborde(page);
    const f = (await fila('Queso').boundingBox())!;
    const s = (await fila('Queso').locator('.stock').boundingBox())!;
    expect(s.x + s.width).toBeLessThanOrEqual(f.x + f.width);
    await page.screenshot({ path: info.outputPath(`lista-${width}.png`), fullPage: true });
  }

  await page.getByRole('button', { name: 'Stock bajo' }).click();
  await expect(fila('Aceite')).toBeHidden();
  await page.getByRole('button', { name: 'Stock bajo' }).click();
  await fila('Aceite').getByRole('button', { name: 'Acciones de Aceite' }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Stock actual').fill('2,5');
  await sinDesborde(page);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(enviados[0]).toMatchObject({ stockActual: '2.5' });
});

test('CP-11: el Cocinero ve el stock y no los precios', async ({ page }) => {
  await entrar(page, '/insumos', 'AVANZADO', 'COCINERO');
  await expect(page.getByRole('row', { name: /Queso/ })).toContainText(/1\.234,567\skg/);
  await expect(page.getByText('Precio')).toHaveCount(0);
  await sinDesborde(page);
});

test('IN-6: el Cocinero registra una merma', async ({ page, isMobile }, info) => {
  const enviados = await entrar(page, '/insumos', 'AVANZADO', 'COCINERO');
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: 'Acciones de Queso mozzarella en barra' }).click();
  await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await sinDesborde(page);
  // En la tarjeta del celular, los tres puntos quedan contra el borde y el stock a la izquierda.
  const fila = page.getByRole('row', { name: /Queso/ });
  const [f, puntos, stock] = await Promise.all(
    [fila, fila.locator('.menu-fila'), fila.locator('.stock')].map((l) => l.boundingBox()),
  );
  expect(f!.x + f!.width - puntos!.x - puntos!.width).toBeLessThan(30);
  if (isMobile) expect(stock!.x - f!.x).toBeLessThan(30);
  await page.screenshot({ path: info.outputPath('menu.png'), fullPage: true });
  await page.getByRole('button', { name: 'Registrar merma' }).click();
  const ventana = page.getByRole('dialog', { name: 'Registrar merma' });
  await ventana.getByLabel('¿Cuánto se perdió?').fill('5');
  await ventana.getByLabel('Motivo').selectOption('Otra');
  await ventana.getByLabel('¿Cuál?').fill('Se cortó la luz');
  await ventana.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(ventana.getByRole('alert').last()).toContainText('El stock cambió mientras tanto');
  await expect(ventana).toContainText(/queda en -2\skg/);
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('merma.png') });
  await ventana.getByRole('button', { name: 'Guardar igual' }).click();
  await expect(ventana).toBeHidden();
  await expect(
    page.getByText(/Merma registrada: Queso mozzarella en barra queda en -2\skg/),
  ).toBeVisible();
  expect(enviados.at(-1)).toEqual({
    ingredienteId: 'queso',
    tipo: 'MERMA',
    cantidad: '5',
    unidad: 'KG',
    motivo: 'Se cortó la luz',
    stockVisto: 3,
  });
});

test('RNF-12: un movimiento lleva a su comprobante', async ({ page, isMobile }, info) => {
  await entrar(page, '/insumos/queso');
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  const stock = page.getByRole('region', { name: 'Stock' });
  await expect(stock.getByText('Stock inicial')).toBeVisible();
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('insumo.png'), fullPage: true });
  await stock.getByRole('link', { name: /Factura 0003-00012345/ }).click();
  await expect(page).toHaveURL(/\/facturas\/c1$/);
});

test('SG-8: con plan básico el stock solo se consulta', async ({ page }) => {
  await entrar(page, '/insumos/queso', 'BASICO');
  const stock = page.getByRole('region', { name: 'Stock' });
  await expect(stock.getByText('Plan avanzado', { exact: true })).toBeVisible();
  await expect(stock.getByText('Sin actualizar desde el 20/12/2026')).toBeVisible();
});

test('IN-4: pregunta si la mercadería ya entró antes de confirmar', async ({ page, isMobile }) => {
  const enviados = await entrar(page, '/facturas/c1/revisar');
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  const ventana = page.getByRole('dialog', { name: /ya entró con el remito R-0001/ });
  await expect(ventana).toBeVisible();
  await sinDesborde(page);
  await ventana.getByRole('button', { name: 'Cancelar' }).click();
  await expect(ventana).toBeHidden();
  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  await ventana.getByRole('button', { name: 'Sí, ya entró' }).click();
  await expect(page.getByText('Factura confirmada.')).toBeVisible();
  expect(enviados.map((e) => e['yaEntro'])).toEqual([undefined, undefined, true]);
});

test('ID-5: al anular avisa cuánto baja el stock', async ({ page }) => {
  await entrar(page, '/facturas/c1');
  await expect(page.getByText('Stock que sumó')).toBeVisible();
  await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('button', { name: 'Anular' }).click();
  await expect(page.getByRole('dialog')).toContainText(/Queso mozzarella baja de 12\skg a 7\skg\./);
});
