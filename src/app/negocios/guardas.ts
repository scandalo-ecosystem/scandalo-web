import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { ServicioSesion } from '../sesion/sesion';
import { Negocio, ServicioNegocios } from './servicio-negocios';

/**
 * Carga los negocios y decide; quien todavía no aceptó los documentos legales va a aceptarlos (SG-1); sin sesión o si la lista no carga, al ingreso.
 */
function segunNegocios(decidir: (lista: Negocio[], s: ServicioNegocios) => boolean | string) {
  return (): boolean | UrlTree | Observable<boolean | UrlTree> => {
    const router = inject(Router);
    const negocios = inject(ServicioNegocios);
    if (!inject(ServicioSesion).iniciada()) return router.createUrlTree(['/ingresar']);
    return negocios.cargar().pipe(
      map((lista) => {
        const r = decidir(lista, negocios);
        return r === true ? true : router.createUrlTree([r === false ? '/ingresar' : r]);
      }),
      catchError((e: HttpErrorResponse) =>
        of(
          router.createUrlTree([
            (e.error as RespuestaError | null)?.detalles?.includes('falta_consentimiento')
              ? '/aceptar-documentos'
              : '/ingresar',
          ]),
        ),
      ),
    );
  };
}

/** Pantallas de trabajo: sin negocio, al alta (SG-2); con varios sin elegir, a elegir (SG-5). */
export const conNegocio: CanActivateFn = segunNegocios((lista, s) =>
  !lista.length ? '/alta-negocio' : s.activo() ? true : '/elegir-negocio',
);

/** Perfil: alcanza con la sesión; carga los negocios para el menú (SG-7). */
export const conSesionYNegocios: CanActivateFn = segunNegocios(() => true);

/** Elegir y agregar negocio: hace falta tener al menos uno. */
export const conNegocios: CanActivateFn = segunNegocios((lista) =>
  lista.length ? true : '/alta-negocio',
);

/** Alta del negocio en el primer ingreso: si ya tiene uno, al Dashboard. */
export const sinNegocio: CanActivateFn = segunNegocios((lista) =>
  lista.length ? '/dashboard' : true,
);
