import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ServicioNegocios } from '../../negocios/servicio-negocios';
import { ServicioSesion } from '../../sesion/sesion';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { NO_AUTORIZADO } from '../../acceso/servicio-acceso';
import { BotonGoogle } from '../google/boton-google';
import { ERROR_GOOGLE } from '../google/servicio-google';
import { RespuestaError } from '../servicio-cuenta';

export const ERROR_INGRESO = 'No pudimos iniciar la sesión. Intentá nuevamente en unos minutos.';
export const CORREO_REENVIADO = 'Te enviamos un correo nuevo.';

/** Ingresá a tu cuenta (CU-02 con correo, SG-3, SG-3.1, SG-3.2). Con Google, BotonGoogle. */
@Component({
  selector: 'app-ingresar',
  imports: [BotonGoogle, DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './ingresar.html',
  styleUrl: '../registro/registro.scss',
})
export class IngresarPage {
  private readonly sesion = inject(ServicioSesion);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);

  private readonly consulta = inject(ActivatedRoute).queryParamMap;

  readonly verificada = toSignal(this.consulta.pipe(map((q) => q.get('verificada') === '1')), {
    initialValue: false,
  });

  readonly cambiada = toSignal(this.consulta.pipe(map((q) => q.get('cambiada') === '1')), {
    initialValue: false,
  });

  readonly eliminada = toSignal(this.consulta.pipe(map((q) => q.get('eliminada') === '1')), {
    initialValue: false,
  });

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    contrasena: ['', Validators.required],
  });

  readonly mostrarContrasena = signal(false);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly sinVerificar = signal(false);
  readonly reenviado = signal<string | null>(null);

  constructor() {
    if (inject(ActivatedRoute).snapshot.queryParamMap.get('google') === 'error') this.falloGoogle();
  }

  /** SG-1.4: permiso denegado o falla de conexión. */
  falloGoogle(): void {
    this.error.set(ERROR_GOOGLE);
  }

  ingresar(): void {
    if (this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.sinVerificar.set(false);
    this.reenviado.set(null);
    const { email, contrasena } = this.form.getRawValue();
    this.sesion.ingresar(email, contrasena).subscribe({
      next: () => {
        this.negocios.olvidarEleccion();
        void this.router.navigateByUrl('/dashboard');
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const cuerpo = (e.error ?? {}) as RespuestaError;
        if (e.status === 423 && cuerpo.detalles?.[0]) {
          this.error.set(
            `${cuerpo.mensaje} Podés volver a intentar a las ${hora(cuerpo.detalles[0])}.`,
          );
        } else if (e.status === 403 && cuerpo.detalles?.includes('cuenta_sin_verificar')) {
          this.sinVerificar.set(true);
          this.error.set(cuerpo.mensaje ?? ERROR_INGRESO);
        } else if (e.status === 401 || cuerpo.detalles?.includes(NO_AUTORIZADO)) {
          this.error.set(cuerpo.mensaje ?? 'Correo o contraseña incorrectos.');
        } else {
          this.error.set(ERROR_INGRESO);
        }
      },
    });
  }

  reenviar(): void {
    this.sesion.reenviarVerificacion(this.form.getRawValue().email).subscribe({
      next: () => this.reenviado.set(CORREO_REENVIADO),
      error: () => this.reenviado.set(ERROR_INGRESO),
    });
  }
}

/** Hora local del dispositivo, por ejemplo 21:35. */
export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
