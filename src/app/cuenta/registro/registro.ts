import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { BotonGoogle } from '../google/boton-google';
import { ERROR_GOOGLE } from '../google/servicio-google';
import { FALTA_LARGO, FALTA_LETRA, FALTA_NUMERO, faltantesContrasena } from '../regla-contrasena';
import { RespuestaError, ServicioCuenta } from '../servicio-cuenta';

const REGLAS = [FALTA_LARGO, FALTA_LETRA, FALTA_NUMERO];

export const ERROR_GENERICO = 'No pudimos crear la cuenta. Intentá nuevamente en unos minutos.';

/** Creá tu cuenta (CU-01 S-1, SG-1). Con Google, BotonGoogle (S-2). */
@Component({
  selector: 'app-registro',
  imports: [BotonGoogle, DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './registro.html',
  styleUrl: './registro.scss',
})
export class RegistroPage {
  private readonly cuenta = inject(ServicioCuenta);

  readonly form = inject(FormBuilder).nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    contrasena: ['', Validators.required],
    aceptaDocumentos: [false, Validators.requiredTrue],
  });

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly mostrarContrasena = signal(false);
  readonly enviando = signal(false);
  readonly intentoEnviar = signal(false);
  readonly error = signal<string | null>(null);
  readonly faltantesServidor = signal<string[]>([]);
  readonly correoEnviado = signal<string | null>(null);

  readonly faltantes = computed(() => {
    const contrasena = this.valores().contrasena ?? '';
    return contrasena || this.intentoEnviar() ? faltantesContrasena(contrasena) : [];
  });

  /** CU-01 E-4: sin la aceptación, el botón queda deshabilitado. */
  readonly aceptado = computed(() => this.valores().aceptaDocumentos === true);

  /** SG-1.4 */
  falloGoogle(): void {
    this.error.set(ERROR_GOOGLE);
  }

  crear(): void {
    this.intentoEnviar.set(true);
    this.error.set(null);
    this.faltantesServidor.set([]);
    if (this.form.invalid || this.faltantes().length > 0 || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.cuenta.registrar(this.form.getRawValue()).subscribe({
      next: (r) => {
        this.enviando.set(false);
        this.correoEnviado.set(r.email);
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const cuerpo = (e.error ?? {}) as RespuestaError;
        if (
          e.status === 400 &&
          cuerpo.detalles?.length &&
          cuerpo.detalles.every((d) => REGLAS.includes(d))
        ) {
          this.faltantesServidor.set(cuerpo.detalles);
        } else {
          this.error.set(
            e.status === 409 || e.status === 400
              ? (cuerpo.mensaje ?? ERROR_GENERICO)
              : ERROR_GENERICO,
          );
        }
      },
    });
  }

  invalido(campo: 'nombre' | 'email'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoEnviar());
  }
}
