import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ServicioSesion } from '../../sesion/sesion';
import { DisenoCuenta } from '../diseno/diseno-cuenta';
import { RespuestaError } from '../servicio-cuenta';

export const ERROR_ACEPTAR = 'No pudimos completar la acción. Intentá nuevamente en unos minutos.';

/** Aceptación de los documentos legales en el primer ingreso con Google (CU-01 S-2, CP-02.1). */
@Component({
  selector: 'app-aceptar-documentos',
  imports: [DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './aceptar-documentos.html',
  styleUrl: '../registro/registro.scss',
})
export class AceptarDocumentosPage {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(ServicioSesion);
  private readonly router = inject(Router);
  private readonly url = `${environment.apiUrl}/me/consentimiento`;

  readonly acepta = new FormControl(false, { nonNullable: true });
  readonly email = signal<string | null>(null);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.http.get<{ email: string; pendiente: boolean }>(this.url).subscribe({
      next: (e) => (e.pendiente ? this.email.set(e.email) : this.entrar()),
      error: () => this.error.set(ERROR_ACEPTAR),
    });
  }

  continuar(): void {
    if (!this.acepta.value || this.enviando()) return;
    this.empezar();
    this.http
      .post<void>(this.url, { aceptaDocumentos: true })
      // El token nuevo ya trae la aceptación.
      .pipe(switchMap(() => this.sesion.renovar()))
      .subscribe({ next: () => this.entrar(), error: (e) => this.fallar(e) });
  }

  /** Borra la cuenta recién creada: no quedan datos de quien no aceptó. */
  cancelar(): void {
    if (this.enviando()) return;
    this.empezar();
    this.http.delete<void>(this.url).subscribe({
      next: () => {
        this.sesion.limpiar();
        void this.router.navigateByUrl('/ingresar');
      },
      error: (e) => this.fallar(e),
    });
  }

  private entrar(): void {
    void this.router.navigateByUrl('/dashboard');
  }

  private empezar(): void {
    this.enviando.set(true);
    this.error.set(null);
  }

  private fallar(e: HttpErrorResponse): void {
    this.enviando.set(false);
    this.error.set(((e.error ?? {}) as RespuestaError).mensaje ?? ERROR_ACEPTAR);
  }
}
