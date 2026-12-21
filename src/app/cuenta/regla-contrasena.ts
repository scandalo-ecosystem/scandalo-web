/** Misma regla que el backend (SG-1, CU-01 E-2): la web solo avisa antes de enviar. */
export const FALTA_LARGO = 'Tiene que tener al menos 8 caracteres.';
export const FALTA_LETRA = 'Falta al menos una letra.';
export const FALTA_NUMERO = 'Falta al menos un número.';

export function faltantesContrasena(contrasena: string | null | undefined): string[] {
  const c = contrasena ?? '';
  const faltan: string[] = [];
  if ([...c].length < 8) faltan.push(FALTA_LARGO);
  if (!/\p{L}/u.test(c)) faltan.push(FALTA_LETRA);
  if (!/\p{Nd}/u.test(c)) faltan.push(FALTA_NUMERO);
  return faltan;
}
