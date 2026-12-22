import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DisenoCuenta } from '../../cuenta/diseno/diseno-cuenta';
import { NOMBRE_PLAN, NOMBRE_ROL, ServicioNegocios } from '../servicio-negocios';

/** Elegí el negocio (SG-5, CU-02 S-2, CP-01.7). */
@Component({
  selector: 'app-elegir-negocio',
  imports: [DisenoCuenta, RouterLink],
  templateUrl: './elegir-negocio.html',
  styleUrl: './elegir-negocio.scss',
})
export class ElegirNegocioPage {
  protected readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  readonly rol = NOMBRE_ROL;
  readonly plan = NOMBRE_PLAN;

  elegir(id: string): void {
    this.negocios.elegir(id);
    void this.router.navigateByUrl('/dashboard');
  }
}
