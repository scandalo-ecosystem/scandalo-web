import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { hora } from '../cuenta/ingresar/ingresar';
import { faltantesContrasena } from '../cuenta/regla-contrasena';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { NOMBRE_ROL, ServicioNegocios } from '../negocios/servicio-negocios';
import { ServicioSesion } from '../sesion/sesion';
import { ServicioTema, Tema } from '../tema/servicio-tema';
import { Foto } from './foto';
import { Perfil, ServicioPerfil } from './servicio-perfil';

export const ARCHIVO_DATOS = 'scandalo-mis-datos.json';
export const CAMBIOS_GUARDADOS = 'Guardamos tus cambios.';
export const CONTRASENA_CAMBIADA = 'Tu contraseña quedó cambiada.';
export const NO_COINCIDEN = 'Las contraseñas no coinciden.';
export const ERROR_GENERAL = 'No pudimos completar la acción. Intentá nuevamente en unos minutos.';

interface Aviso {
  tipo: 'exito' | 'error';
  texto: string;
}

const exito = (texto: string): Aviso => ({ tipo: 'exito', texto });

/** Texto de la API o, si no hay, el general. El bloqueo suma la hora, igual que en el ingreso. */
function falla(e: HttpErrorResponse): Aviso {
  const cuerpo = (e.error ?? {}) as RespuestaError;
  let texto = cuerpo.mensaje ?? ERROR_GENERAL;
  if (e.status === 423 && cuerpo.detalles?.[0]) {
    texto += ` Podés volver a intentar a las ${hora(cuerpo.detalles[0])}.`;
  }
  return { tipo: 'error', texto };
}

/** Mi perfil (Figma 14, CU-06, SG-7). */
@Component({
  selector: 'app-perfil',
  imports: [Foto, ReactiveFormsModule],
  templateUrl: './perfil.html',
  styleUrl: './perfil.scss',
})
export class PerfilPage {
  private readonly servicio = inject(ServicioPerfil);
  protected readonly sesion = inject(ServicioSesion);
  protected readonly tema = inject(ServicioTema);
  private readonly router = inject(Router);
  private readonly negocios = inject(ServicioNegocios);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly ventana = viewChild<ElementRef<HTMLDialogElement>>('ventana');

  /** La configuración es del negocio activo: se pasa a trabajar en ese (Manual 11.2). */
  configurar(id: string): void {
    this.negocios.cambiar(id);
    void this.router.navigateByUrl('/negocio/usuarios');
  }

  readonly temas: { valor: Tema; texto: string }[] = [
    { valor: 'claro', texto: 'Claro' },
    { valor: 'oscuro', texto: 'Oscuro' },
    { valor: 'sistema', texto: 'Sistema' },
  ];
  readonly nombreRol = NOMBRE_ROL;
  readonly perfil = signal<Perfil | null>(null);
  readonly errorCarga = signal(false);
  readonly formaDeIngreso = computed(() => {
    const p = this.perfil();
    if (!p?.conGoogle) return 'Ingresa con correo y contraseña';
    return p.conContrasena ? 'Ingresa con Google o con correo y contraseña' : 'Ingresa con Google';
  });

  readonly nombre = this.fb.control('');
  readonly guardando = signal(false);
  readonly avisoNombre = signal<Aviso | null>(null);

  readonly clave = this.fb.group({ actual: '', nueva: '', repetida: '' });
  readonly verActual = signal(false);
  readonly verNueva = signal(false);
  readonly cambiando = signal(false);
  readonly faltantes = signal<string[]>([]);
  readonly noCoinciden = signal(false);
  readonly avisoClave = signal<Aviso | null>(null);

  readonly avisoResumen = signal<Aviso | null>(null);
  readonly avisoDatos = signal<Aviso | null>(null);

  readonly confirmacion = this.fb.control('');
  readonly eliminando = signal(false);
  readonly avisoBaja = signal<Aviso | null>(null);

  /** Mismo texto que la API en el 409 (Figma 14). */
  readonly bloqueo = computed(() => {
    const n = this.perfil()?.unicoDuenoDe ?? [];
    if (!n.length) return null;
    const lista = n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`;
    const cuales = n.length === 1 ? 'ese negocio' : 'esos negocios';
    return `Sos el único Dueño de ${lista}. Antes de eliminar la cuenta, asigná otro Dueño o eliminá ${cuales}.`;
  });

  constructor() {
    this.servicio.obtener().subscribe({
      next: (p) => {
        this.perfil.set(p);
        this.nombre.setValue(p.nombre);
      },
      error: () => this.errorCarga.set(true),
    });
  }

  guardarNombre(): void {
    const nombre = this.nombre.value.trim();
    if (this.guardando()) return;
    if (!nombre) {
      this.avisoNombre.set({ tipo: 'error', texto: 'Escribí tu nombre.' });
      return;
    }
    this.guardando.set(true);
    this.avisoNombre.set(null);
    this.servicio.modificar({ nombre }).subscribe({
      next: () => {
        this.guardando.set(false);
        this.perfil.update((p) => p && { ...p, nombre });
        this.sesion.actual.update((u) => u && { ...u, nombre });
        this.avisoNombre.set(exito(CAMBIOS_GUARDADOS));
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        this.avisoNombre.set(falla(e));
      },
    });
  }

  cambiarClave(): void {
    if (this.cambiando()) return;
    const { actual, nueva, repetida } = this.clave.getRawValue();
    this.avisoClave.set(actual ? null : { tipo: 'error', texto: 'Escribí tu contraseña actual.' });
    this.faltantes.set(faltantesContrasena(nueva));
    this.noCoinciden.set(nueva !== repetida);
    if (!actual || this.faltantes().length || this.noCoinciden()) return;
    this.cambiando.set(true);
    this.servicio.cambiarContrasena(actual, nueva).subscribe({
      next: () => {
        this.cambiando.set(false);
        this.clave.reset();
        this.avisoClave.set(exito(CONTRASENA_CAMBIADA));
      },
      error: (e: HttpErrorResponse) => {
        this.cambiando.set(false);
        this.avisoClave.set(falla(e));
      },
    });
  }

  cambiarResumen(casilla: HTMLInputElement): void {
    const recibeResumen = casilla.checked;
    this.avisoResumen.set(null);
    casilla.disabled = true;
    this.servicio.modificar({ recibeResumen }).subscribe({
      next: () => {
        casilla.disabled = false;
        this.perfil.update((p) => p && { ...p, recibeResumen });
      },
      error: (e: HttpErrorResponse) => {
        casilla.disabled = false;
        casilla.checked = !recibeResumen;
        this.avisoResumen.set(falla(e));
      },
    });
  }

  descargar(): void {
    this.avisoDatos.set(null);
    this.servicio.datos().subscribe({
      next: (d) => {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }),
        );
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = ARCHIVO_DATOS;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url));
      },
      error: (e: HttpErrorResponse) => this.avisoDatos.set(falla(e)),
    });
  }

  abrirBaja(): void {
    this.confirmacion.reset();
    this.avisoBaja.set(null);
    this.ventana()?.nativeElement.showModal();
  }

  cerrarBaja(): void {
    this.ventana()?.nativeElement.close();
  }

  correoConfirmado(): boolean {
    return this.confirmacion.value.trim().toLowerCase() === this.perfil()?.email.toLowerCase();
  }

  eliminar(): void {
    if (!this.correoConfirmado() || this.eliminando()) return;
    this.eliminando.set(true);
    this.avisoBaja.set(null);
    this.servicio.eliminar(this.confirmacion.value.trim()).subscribe({
      next: () => {
        this.cerrarBaja();
        this.sesion.limpiar();
        void this.router.navigateByUrl('/ingresar?eliminada=1');
      },
      error: (e: HttpErrorResponse) => {
        this.eliminando.set(false);
        this.avisoBaja.set(falla(e));
      },
    });
  }
}
