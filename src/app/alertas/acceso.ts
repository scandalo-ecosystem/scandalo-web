import { Alerta, TipoAlerta } from './servicio-alertas';

export const ICONO_ALERTA: Record<TipoAlerta, string> = {
  AUMENTO_PRECIO: 'sube',
  MARGEN_EN_RIESGO: 'baja',
  STOCK_BAJO: 'insumos',
  OCR_PENDIENTE: 'facturas',
};

export interface Acceso {
  texto: string;
  ruta: string[];
  parametros?: Record<string, string>;
}

/** Dónde se corrige una alerta. Los pedidos son del plan avanzado. */
export function accesoA(a: Alerta, avanzado: boolean): Acceso {
  if (a.tipo === 'OCR_PENDIENTE') {
    const comprobante = ['/facturas', a.entidadId];
    if (a.estado === 'CON_ERROR') {
      return { texto: 'Cargar a mano', ruta: [...comprobante, 'revisar'] };
    }
    return a.estado === 'CONFIRMADO' || a.estado === 'ANULADO'
      ? { texto: 'Ver detalle', ruta: comprobante }
      : { texto: 'Revisar', ruta: [...comprobante, 'revisar'] };
  }
  if (a.tipo === 'STOCK_BAJO') {
    return avanzado && !a.resuelta
      ? {
          texto: 'Armar pedido',
          ruta: ['/proveedores/pedidos/nuevo'],
          parametros: { insumo: a.entidadId },
        }
      : { texto: 'Ver insumo', ruta: ['/insumos', a.entidadId] };
  }
  return a.tipo === 'MARGEN_EN_RIESGO'
    ? { texto: 'Ver escandallo', ruta: ['/menu', a.entidadId] }
    : { texto: 'Ver platos afectados', ruta: ['/menu'], parametros: { insumo: a.entidadId } };
}
