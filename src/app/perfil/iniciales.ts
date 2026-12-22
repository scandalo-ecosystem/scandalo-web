/** Iniciales del primer y el último nombre, mientras no haya foto (la trae Google). */
export function iniciales(nombre: string | null | undefined): string {
  const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? [partes[0], partes[partes.length - 1]] : partes;
  return letras.map((p) => [...p][0].toLocaleUpperCase('es')).join('');
}
