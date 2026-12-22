import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { faltantesContrasena } from '../regla-contrasena';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { RespuestaError, ServicioCuenta } from '../servicio-cuenta';

export const ERROR_GUARDAR =
  'No pudimos guardar la contraseña. Intentá nuevamente en unos minutos.';

/**
 * Token de recuperación que Supabase deja en el fragmento del enlace (#access_token=…&type=recovery).
 * Con error_code o sin token, el enlace venció o ya se usó.
 */
export function tokenDelEnlace(fragmento: string | null): string | null {
  const p = new URLSearchParams(fragmento ?? '');
  const token = p.get('access_token');
  return token && !p.get('error_code') && p.get('type') === 'recovery' ? token : null;
}

/** Creá una contraseña nueva (CU-03, SG-4, Manual 3.4 pasos 3 y 4). */
@Component({
  selector: 'app-nueva-contrasena',
  imports: [DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './nueva-contrasena.html',
  styleUrl: '../registro/registro.scss',
})
export class NuevaContrasenaPage {
  private readonly cuenta = inject(ServicioCuenta);
  private readonly router = inject(Router);

  /** Se lee una sola vez y se borra de la barra de direcciones para que no quede en el historial. */
  private readonly token = tokenDelEnlace(inject(ActivatedRoute).snapshot.fragment);

  readonly form = inject(FormBuilder).nonNullable.group({
    contrasena: ['', Validators.required],
  });

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly vencido = signal(this.token === null);
  readonly mostrarContrasena = signal(false);
  readonly enviando = signal(false);
  readonly intentado = signal(false);
  readonly error = signal<string | null>(null);
  readonly faltantesServidor = signal<string[]>([]);
  readonly faltantes = computed(() =>
    this.intentado() ? faltantesContrasena(this.valores().contrasena) : [],
  );

  constructor() {
    inject(Location).replaceState('/nueva-contrasena');
  }

  guardar(): void {
    this.intentado.set(true);
    this.faltantesServidor.set([]);
    this.error.set(null);
    if (!this.token || this.faltantes().length > 0 || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.cuenta.nuevaContrasena(this.token, this.form.getRawValue().contrasena).subscribe({
      next: () => void this.router.navigateByUrl('/ingresar?cambiada=1'),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const cuerpo = (e.error ?? {}) as RespuestaError;
        if (e.status === 401) {
          this.vencido.set(true);
        } else if (e.status === 400 && cuerpo.detalles?.length) {
          this.faltantesServidor.set(cuerpo.detalles);
        } else if (e.status === 400 && cuerpo.mensaje) {
          this.error.set(cuerpo.mensaje);
        } else {
          this.error.set(ERROR_GUARDAR);
        }
      },
    });
  }
}
