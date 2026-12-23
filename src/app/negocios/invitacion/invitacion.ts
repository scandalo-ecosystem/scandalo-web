import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DisenoCuenta } from '../../cuenta/diseno/diseno-cuenta';
import { RespuestaError } from '../../cuenta/servicio-cuenta';
import { ServicioSesion } from '../../sesion/sesion';
import { NOMBRE_ROL } from '../servicio-negocios';
import { Oferta, ServicioInvitacion } from './servicio-invitacion';

export const ERROR_INVITACION =
  'No pudimos completar la acción. Intentá nuevamente en unos minutos.';

/** Aceptar una invitación, con sesión o antes de tenerla (CU-05, SG-6). */
@Component({
  selector: 'app-invitacion',
  imports: [DisenoCuenta, RouterLink],
  templateUrl: './invitacion.html',
  styleUrl: '../../cuenta/registro/registro.scss',
  styles: `
    a.principal {
      display: block;
      text-align: center;
    }

    .otra {
      text-align: center;
      line-height: 1.5;
    }
  `,
})
export class InvitacionPage {
  private readonly servicio = inject(ServicioInvitacion);
  private readonly router = inject(Router);
  protected readonly sesion = inject(ServicioSesion);

  readonly nombreRol = NOMBRE_ROL;
  readonly oferta = signal<Oferta | null>(null);
  readonly error = signal<string | null>(null);
  /** El enlace venció, se canceló o ya se usó. */
  readonly noSirve = signal(false);
  readonly enviando = signal(false);

  constructor() {
    this.cargar();
    if (this.sesion.iniciada() && !this.sesion.actual()) {
      this.sesion.usuario().subscribe({ error: (e) => this.faltaAceptar(e) });
    }
  }

  cargar(): void {
    this.error.set(null);
    this.servicio.ver().subscribe({
      next: (o) => this.oferta.set(o),
      error: (e: HttpErrorResponse) => this.fallar(e),
    });
  }

  aceptar(): void {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    this.servicio.aceptar().subscribe({
      next: () => void this.router.navigateByUrl('/dashboard'),
      error: (e: HttpErrorResponse) => this.fallar(e),
    });
  }

  /** La invitación queda guardada: se retoma al ingresar con la otra cuenta. */
  usarOtraCuenta(): void {
    this.sesion.salir();
  }

  ahoraNo(): void {
    this.servicio.olvidar();
    void this.router.navigateByUrl(this.sesion.iniciada() ? '/dashboard' : '/ingresar');
  }

  /** Primer ingreso con Google: antes acepta los documentos legales (SG-1) y después vuelve acá. */
  private faltaAceptar(e: HttpErrorResponse): boolean {
    const falta = !!(e.error as RespuestaError | null)?.detalles?.includes('falta_consentimiento');
    if (falta) void this.router.navigateByUrl('/aceptar-documentos');
    return falta;
  }

  private fallar(e: HttpErrorResponse): void {
    if (this.faltaAceptar(e)) return;
    this.enviando.set(false);
    const mensaje = (e.error as RespuestaError | null)?.mensaje;
    if (e.status === 404 || e.status === 409) {
      this.oferta.set(null);
      this.noSirve.set(true);
    }
    this.error.set(
      [403, 404, 409].includes(e.status) ? (mensaje ?? ERROR_INVITACION) : ERROR_INVITACION,
    );
  }
}
