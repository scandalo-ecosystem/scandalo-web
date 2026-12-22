/** Minúsculas y sin acentos, como busca el backend. */
export const plano = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0308]/g, '');
