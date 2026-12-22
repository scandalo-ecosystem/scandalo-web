import { Unidad } from '../insumos/servicio-insumos';

/**
 * Cuentas de la revisión con enteros exactos (RNF-11): los números viajan como texto con punto decimal y
 * el resultado coincide al centavo con el que guarda el backend (PreciosDeFactura.java).
 */

/** Potencia de diez respecto de la unidad menor (IN-7). */
const POTENCIA: Record<Unidad, number> = { KG: 3, G: 0, L: 3, ML: 0, UNIDAD: 0 };
const MAGNITUD: Record<Unidad, string> = { KG: 'm', G: 'm', L: 'v', ML: 'v', UNIDAD: 'u' };

export const compatibles = (a: Unidad, b: Unidad) => MAGNITUD[a] === MAGNITUD[b];

const dividir = (a: bigint, b: bigint) => (2n * a + b) / (2n * b);
const modulo = (n: bigint) => (n < 0n ? -n : n);
const diez = (n: number) => 10n ** BigInt(n);

/** «1.5» con 2 decimales → 150n. */
export function entero(texto: string | null, decimales: number): bigint | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(texto ?? '');
  if (!m) return null;
  const resto = m[2] ?? '';
  return dividir(BigInt(m[1] + resto) * diez(decimales), diez(resto.length));
}

const centavos = (texto: string | null) => entero(texto, 2);
const milesimos = (texto: string | null) => entero(texto, 3);

/** 150n → «1.50». */
const texto = (n: bigint) => `${n / 100n}.${String(n % 100n).padStart(2, '0')}`;

export const positivo = (t: string | null) => (entero(t, 3) ?? 0n) > 0n;

/** Cantidad por precio, al centavo; null si falta alguno. */
export function importe(cantidad: string | null, precio: string | null): string | null {
  const c = milesimos(cantidad);
  const p = centavos(precio);
  return c === null || p === null ? null : texto(dividir(c * p, 1000n));
}

/** Si el subtotal no es cantidad por precio, más allá del redondeo del precio. */
export function noCierra(cantidad: string | null, precio: string | null, subtotal: string | null) {
  const esperado = centavos(importe(cantidad, precio));
  const leido = centavos(subtotal);
  if (esperado === null || leido === null) return false;
  return modulo(esperado - leido) > 100n + milesimos(cantidad)! / 2000n;
}

export interface Compra {
  ingredienteId: string;
  cantidad: string;
  unidad: Unidad;
  subtotal: string;
}

/** Precio que deja la factura en cada insumo, promediado si está en varios renglones. */
export function preciosNuevos(
  compras: Compra[],
  unidades: Map<string, Unidad>,
): Map<string, number> {
  const sumas = new Map<string, { importe: bigint; cantidad: bigint }>();
  for (const c of compras) {
    const s = sumas.get(c.ingredienteId) ?? { importe: 0n, cantidad: 0n };
    s.importe += centavos(c.subtotal)!;
    s.cantidad += milesimos(c.cantidad)! * diez(POTENCIA[c.unidad]);
    sumas.set(c.ingredienteId, s);
  }
  return new Map(
    [...sumas].map(([id, s]) => [
      id,
      Number(texto(dividir(s.importe * diez(3 + POTENCIA[unidades.get(id)!]), s.cantidad))),
    ]),
  );
}

export interface Diferencia {
  suma: number;
  diferencia: number;
}

/** null si el total coincide con los ítems, con o sin impuestos, o si no hay qué comparar (ID-3.2). */
export function diferenciaTotal(
  subtotales: (string | null)[],
  impuestos: string | null,
  total: string | null,
): Diferencia | null {
  const t = centavos(total);
  const conocidos = subtotales.map(centavos).filter((s) => s !== null);
  if (t === null || !conocidos.length) return null;
  const suma = conocidos.reduce((a, b) => a + b, 0n);
  const conImpuestos = suma + (centavos(impuestos) ?? 0n);
  const cerca = modulo(t - conImpuestos) < modulo(t - suma) ? conImpuestos : suma;
  const falta = modulo(t - cerca);
  return falta <= 100n ? null : { suma: Number(texto(cerca)), diferencia: Number(texto(falta)) };
}
