import { NOMBRE_UNIDAD, Unidad } from './servicio-insumos';

/**
 * Lee un número escrito a la argentina («1.234,56») y lo devuelve como texto con punto decimal, sin
 * pasar por number para no perder centavos (RNF-11). null si no es un número.
 */
export function leerNumero(texto: string): string | null {
  const t = texto.replace(/[\s$]/g, '');
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(t) || /^\d+(,\d*)?$/.test(t)) {
    return t.replaceAll('.', '').replace(',', '.').replace(/\.$/, '');
  }
  // «12.5»: un punto que no separa miles es un decimal.
  return /^(\d+\.\d{1,2}|0\.\d+)$/.test(t) ? t : null;
}

/** Para completar un casillero: 1234.5 → «1.234,5». */
export function escribirNumero(valor: number | null, decimales = 2): string {
  return valor === null
    ? ''
    : new Intl.NumberFormat('es-AR', {
        useGrouping: 'always',
        maximumFractionDigits: decimales,
      } as unknown as Intl.NumberFormatOptions).format(valor);
}

/** «7 kg», «12 unidades». */
export function cantidadConUnidad(valor: number, unidad: Unidad): string {
  const nombre = unidad === 'UNIDAD' && Math.abs(valor) !== 1 ? 'unidades' : NOMBRE_UNIDAD[unidad];
  return `${escribirNumero(valor, 3)}\u00a0${nombre}`;
}

/** Precio en la moneda del negocio, sin centavos cuando son cero. */
export function precioEnMoneda(valor: number, moneda: string): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: moneda,
    minimumFractionDigits: Number.isInteger(valor) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(valor);
}
