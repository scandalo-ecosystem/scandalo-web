# scandalo-web

Aplicación web de **Scandalo** en Angular 22, adaptable a computadora y celular. Se publica en Vercel.

La especificación está en el repositorio [Desarrollo](https://github.com/scandalo-ecosystem/Desarrollo), en `docs/especificacion/`; las pantallas, en `docs/pantallas/`.

## Requisitos

- Node.js 26 LTS.

## Uso

| Qué | Comando |
|---|---|
| Instalar | `npm ci` |
| Correr en local (http://localhost:4200) | `npm start` |
| Lint y formato | `npm run lint` y `npx prettier --check "src/**/*.{ts,html,scss}"` |
| Pruebas (Vitest) | `npm test -- --watch=false` |
| Compilar para producción | `npm run build` |

La URL del Backend Core está en `src/environments/`: `environment.development.ts` para local (puerto 8080) y `environment.ts` para Vercel.

Por ahora la aplicación tiene solo la página de estado, que consulta `GET /estado` del backend.
