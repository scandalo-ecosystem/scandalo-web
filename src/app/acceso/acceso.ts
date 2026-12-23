import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DisenoCuenta } from '../cuenta/diseno/diseno-cuenta';
import { ServicioInvitacion } from '../negocios/invitacion/servicio-invitacion';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { ERROR_NO_AUTORIZADO, ServicioAcceso } from './servicio-acceso';

export const ERROR_ACCESO = 'No pudimos completar la acción. Intentá nuevamente en unos minutos.';

/** Puerta de la versión de prueba publicada: pide un correo autorizado antes del ingreso. */
@Component({
  selector: 'app-acceso',
  imports: [DisenoCuenta, ReactiveFormsModule],
  template: `
    <app-diseno-cuenta>
      <h1>Acceso de desarrolladores</h1>
      <p class="subtitulo">
        Esta versión de Scandalo es de prueba. Escribí tu correo para continuar.
      </p>
      <form (submit)="$event.preventDefault(); continuar()" novalidate>
        <label for="email">Correo electrónico</label>
        <input
          id="email"
          type="email"
          [formControl]="email"
          autocomplete="email"
          placeholder="tu@correo.com"
        />
        @if (email.invalid && email.touched) {
          <p class="error-campo">Escribí un correo válido.</p>
        }
        @if (error(); as e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        <button type="submit" class="principal" [disabled]="enviando()">Continuar</button>
      </form>
    </app-diseno-cuenta>
  `,
  styleUrl: '../cuenta/registro/registro.scss',
  // «desarrolladores» no entra en 360 px con las tipografías más anchas de algunos celulares.
  styles: `
    h1 {
      font-size: clamp(1.5rem, 7vw, 2.4rem);
      overflow-wrap: anywhere;
    }
  `,
})
export class AccesoPage {
  private readonly acceso = inject(ServicioAcceso);
  private readonly router = inject(Router);
  private readonly invitacion = inject(ServicioInvitacion);

  readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  readonly enviando = signal(false);
  private readonly fallo = signal<string | null>(null);
  /** El rechazo puede llegar con la puerta ya abierta, si había otra sesión iniciada. */
  readonly error = computed(
    () => this.fallo() ?? (this.acceso.rechazado() ? ERROR_NO_AUTORIZADO : null),
  );

  continuar(): void {
    if (this.email.invalid || this.enviando()) {
      this.email.markAsTouched();
      return;
    }
    this.enviando.set(true);
    this.fallo.set(null);
    this.acceso.rechazado.set(false);
    this.acceso.pasar(this.email.value).subscribe({
      next: () => {
        this.enviando.set(false);
        void this.router.navigateByUrl(this.invitacion.token() ? '/invitacion' : '/ingresar');
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.fallo.set((e.error as RespuestaError | null)?.mensaje ?? ERROR_ACCESO);
      },
    });
  }
}
