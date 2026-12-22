import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { ServicioCuenta } from '../servicio-cuenta';

export const ENLACE_ENVIADO =
  'Si hay una cuenta con ese correo, te enviamos un enlace. Vale por una hora.';
export const ERROR_ENVIO = 'No pudimos enviar el correo. Intentá nuevamente en unos minutos.';

/** Recuperá tu contraseña (CU-03, SG-4, Manual 3.4 pasos 1 y 2). */
@Component({
  selector: 'app-recuperar',
  imports: [DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './recuperar.html',
  styleUrl: '../registro/registro.scss',
})
export class RecuperarPage {
  private readonly cuenta = inject(ServicioCuenta);

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly enviando = signal(false);
  readonly enviado = signal(false);
  readonly error = signal<string | null>(null);

  invalido(): boolean {
    const c = this.form.controls.email;
    return c.invalid && c.touched;
  }

  enviar(): void {
    if (this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.cuenta.recuperar(this.form.getRawValue().email).subscribe({
      next: () => {
        this.enviando.set(false);
        this.enviado.set(true);
      },
      error: () => {
        this.enviando.set(false);
        this.error.set(ERROR_ENVIO);
      },
    });
  }
}
