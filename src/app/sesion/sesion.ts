import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';

/** Sesión guardada en el dispositivo (SG-3: sigue abierta hasta que el usuario la cierre). */
export interface DatosSesion {
  tokenAcceso: string;
  tokenRenovacion: string;
  /** Vencimiento del token de acceso, ISO 8601. */
  vence: string;
}

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  foto?: string | null;
}

export const CLAVE_SESION = 'scandalo.sesion';

/** Marca las solicitudes que no llevan el token ni se reintentan (ingreso, renovación). */
export const SIN_TOKEN = new HttpContextToken<boolean>(() => false);

/** Inicio, renovación y cierre de sesión contra el Backend Core (CU-02, CU-07). */
@Injectable({ providedIn: 'root' })
export class ServicioSesion {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly api = environment.apiUrl;
  private renovando: Observable<DatosSesion | null> | null = null;

  readonly datos = signal<DatosSesion | null>(leer());

  /** Usuario de la sesión, para el menú; el perfil lo actualiza al cambiar el nombre. */
  readonly actual = signal<Usuario | null>(null);

  /** Avisa que la sesión se cerró, para que otros servicios borren lo que guardan del usuario. */
  readonly cerrada = new Subject<void>();

  iniciada(): boolean {
    return this.datos() !== null;
  }

  ingresar(email: string, contrasena: string): Observable<void> {
    return this.http
      .post<DatosSesion>(
        `${this.api}/auth/ingresar`,
        { email, contrasena },
        { context: sinToken() },
      )
      .pipe(map((d) => this.iniciar(d)));
  }

  reenviarVerificacion(email: string): Observable<void> {
    return this.http.post<void>(
      `${this.api}/auth/reenviar-verificacion`,
      { email },
      { context: sinToken() },
    );
  }

  /** Renueva una sola vez aunque la pidan varias solicitudes a la vez; null si la sesión ya no sirve. */
  renovar(): Observable<DatosSesion | null> {
    const actual = this.datos();
    if (!actual) return of(null);
    this.renovando ??= this.http
      .post<DatosSesion>(
        `${this.api}/auth/renovar`,
        { tokenRenovacion: actual.tokenRenovacion },
        { context: sinToken() },
      )
      .pipe(
        tap((d) => this.iniciar(d)),
        catchError(() => {
          this.limpiar();
          return of(null);
        }),
        finalize(() => (this.renovando = null)),
        shareReplay(1),
      );
    return this.renovando;
  }

  usuario(): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.api}/me`).pipe(tap((u) => this.actual.set(u)));
  }

  /** SG-9: revoca la sesión en Supabase, la borra del dispositivo y vuelve al ingreso. */
  salir(): void {
    const fin = () => {
      this.limpiar();
      void this.router.navigateByUrl('/ingresar');
    };
    if (!this.datos()) {
      fin();
      return;
    }
    this.http.post<void>(`${this.api}/auth/salir`, {}).subscribe({ next: fin, error: fin });
  }

  limpiar(): void {
    localStorage.removeItem(CLAVE_SESION);
    this.datos.set(null);
    this.actual.set(null);
    this.cerrada.next();
  }

  /** Guarda la sesión; el ingreso con Google la recibe directo de Supabase. */
  iniciar(d: DatosSesion): void {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(d));
    this.datos.set(d);
  }
}

export function sinToken(): HttpContext {
  return new HttpContext().set(SIN_TOKEN, true);
}

function leer(): DatosSesion | null {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null') as DatosSesion | null;
    return d?.tokenAcceso && d.tokenRenovacion ? d : null;
  } catch {
    return null;
  }
}
