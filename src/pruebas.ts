import { beforeEach } from 'vitest';

// Los archivos de prueba comparten navegador simulado: lo que guarda uno no puede desviar a otro.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
