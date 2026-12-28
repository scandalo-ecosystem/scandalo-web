import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  GuardResult,
  RedirectCommand,
  Router,
} from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { ServicioSesion } from '../sesion/sesion';
import { ServicioInvitacion } from './invitacion/servicio-invitacion';
import { Negocio, ServicioNegocios } from './servicio-negocios';

/**
 * Carga los negocios y decide. Quien todavía no aceptó los documentos legales va a aceptarlos (SG-1);
 * sin sesión, al ingreso; si el servidor falla, al aviso con «Reintentar».
 */
function segunNegocios(
  decidir: (
    lista: Negocio[],
    s: ServicioNegocios,
    ruta: ActivatedRouteSnapshot,
  ) => boolean | string,
  sinDesvio = false,
) {
  return (ruta: ActivatedRouteSnapshot): GuardResult | Observable<GuardResult> => {
    const router = inject(Router);
    const negocios = inject(ServicioNegocios);
    const sesion = inject(ServicioSesion);
    const invitacion = inject(ServicioInvitacion);
    if (!sesion.iniciada()) return router.createUrlTree(['/ingresar']);
    return negocios.cargar().pipe(
      map((lista) => {
        const r = decidir(lista, negocios, ruta);
        // Quien llegó por una invitación la resuelve antes de seguir (CU-05).
        if (invitacion.token() && !sinDesvio) return router.createUrlTree(['/invitacion']);
        return r === true ? true : router.createUrlTree([r === false ? '/ingresar' : r]);
      }),
      catchError((e: HttpErrorResponse) => {
        const detalles = (e.error as RespuestaError | null)?.detalles;
        if (detalles?.includes('falta_consentimiento'))
          return of(router.createUrlTree(['/aceptar-documentos']));
        // Con la sesión abierta, /ingresar vuelve al Dashboard: sería un bucle sin fin.
        if (sesion.iniciada())
          return of(
            new RedirectCommand(router.createUrlTree(['/sin-servicio']), {
              skipLocationChange: true,
            }),
          );
        return of(router.createUrlTree(['/ingresar']));
      }),
    );
  };
}

/** Pantallas de trabajo: sin negocio, al alta (SG-2); con varios sin elegir, a elegir (SG-5). */
export const conNegocio: CanActivateFn = segunNegocios((lista, s) =>
  !lista.length ? '/alta-negocio' : s.activo() ? true : '/elegir-negocio',
);

/** Secciones que el Cocinero no usa: va al Menú (tabla 6.1). El backend las rechaza igual (403). */
export const conGestion: CanActivateFn = segunNegocios((_, s) =>
  s.activo()?.rol === 'COCINERO' ? '/menu' : true,
);

/** El enlace de un plato sirve a todos: el Cocinero ve la receta y los demás, el escandallo (CU-25). */
export const conEscandallo: CanActivateFn = segunNegocios((_, s, ruta) =>
  s.activo()?.rol === 'COCINERO' ? `/menu/${ruta.params['id']}/receta` : true,
);

export const conReceta: CanActivateFn = segunNegocios((_, s, ruta) =>
  s.activo()?.rol === 'COCINERO' ? true : `/menu/${ruta.params['id']}`,
);

/** Importar la carta es del Dueño (CU-24). */
export const conDueno: CanActivateFn = segunNegocios((_, s) =>
  s.activo()?.rol === 'DUENO' ? true : '/menu',
);

/** Perfil: alcanza con la sesión; carga los negocios para el menú (SG-7). */
export const conSesionYNegocios: CanActivateFn = segunNegocios(() => true, true);

/** Elegir y agregar negocio: hace falta tener al menos uno. */
export const conNegocios: CanActivateFn = segunNegocios((lista) =>
  lista.length ? true : '/alta-negocio',
);

/** Alta del negocio en el primer ingreso: si ya tiene uno, al Dashboard. */
export const sinNegocio: CanActivateFn = segunNegocios((lista) =>
  lista.length ? '/dashboard' : true,
);
