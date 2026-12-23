const formato = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** 44 → «44,0%». */
export const porcentaje = (valor: number) => `${formato.format(valor)}%`;
