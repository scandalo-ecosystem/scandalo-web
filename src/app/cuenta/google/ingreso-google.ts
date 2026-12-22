import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ServicioNegocios } from '../../negocios/servicio-negocios';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { ServicioGoogle } from './servicio-google';

/** Vuelta de Google: termina el ingreso o vuelve con el error de SG-1.4. */
@Component({
  selector: 'app-ingreso-google',
  imports: [DisenoCuenta],
  template: `<app-diseno-cuenta><p role="status">Ingresando con Google…</p></app-diseno-cuenta>`,
})
export class IngresoGooglePage {
  constructor() {
    const router = inject(Router);
    const negocios = inject(ServicioNegocios);
    const ruta = inject(ActivatedRoute).snapshot;
    // El código o el error no quedan en el historial.
    const ir = (url: string) => void router.navigateByUrl(url, { replaceUrl: true });
    inject(ServicioGoogle)
      .completar(ruta.queryParamMap.get('code'))
      .subscribe({
        next: () => {
          negocios.olvidarEleccion();
          ir('/dashboard');
        },
        error: () => ir('/ingresar?google=error'),
      });
  }
}
