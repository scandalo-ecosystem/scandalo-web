import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NOMBRE_ROL, ServicioNegocios } from '../negocios/servicio-negocios';
import { iniciales } from '../perfil/iniciales';
import { ServicioSesion } from '../sesion/sesion';
import { ICONOS } from './iconos';

interface Seccion {
  ruta: string;
  texto: string;
  icono: string;
}

/** Secciones de «Administración» (Manual, sección 4). */
export const SECCIONES: Seccion[] = [
  { ruta: '/insumos', texto: 'Insumos', icono: 'insumos' },
  { ruta: '/proveedores', texto: 'Proveedores', icono: 'proveedores' },
  { ruta: '/menu', texto: 'Menú', icono: 'menu' },
  { ruta: '/facturas', texto: 'Facturas', icono: 'facturas' },
  { ruta: '/reportes', texto: 'Reportes y alertas', icono: 'alertas' },
];

/** Barra inferior del celular: las cuatro secciones de uso diario (Manual, sección 4). */
export const BARRA: Seccion[] = [
  { ruta: '/dashboard', texto: 'Inicio', icono: 'inicio' },
  { ruta: '/facturas', texto: 'Facturas', icono: 'facturas' },
  { ruta: '/menu', texto: 'Menú', icono: 'menu' },
  { ruta: '/reportes', texto: 'Alertas', icono: 'alertas' },
];

/** Marco de las pantallas de trabajo: menú lateral (Figma 04) o barra inferior en el celular. */
@Component({
  selector: 'app-marco',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './marco.html',
  styleUrl: './marco.scss',
})
export class MarcoPage {
  protected readonly sesion = inject(ServicioSesion);
  protected readonly negocios = inject(ServicioNegocios);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);

  /** Selector de negocios del celular, abierto o cerrado. */
  readonly selectorAbierto = signal(false);

  readonly secciones = SECCIONES;
  readonly barra = BARRA;
  readonly usuario = this.sesion.actual;
  readonly iniciales = computed(() => iniciales(this.usuario()?.nombre));
  /** Sin negocios solo se llega al perfil: no hay secciones para mostrar. */
  readonly sinNegocios = computed(() => !this.negocios.lista()?.length);
  readonly rol = computed(() => {
    const activo = this.negocios.activo();
    return activo ? NOMBRE_ROL[activo.rol] : '';
  });

  constructor() {
    this.sesion
      .usuario()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
  }

  /** SG-5: cambia de negocio y vuelve a su Dashboard. */
  cambiar(id: string): void {
    this.selectorAbierto.set(false);
    if (id !== this.negocios.activo()?.id) this.negocios.cambiar(id);
    void this.router.navigateByUrl('/dashboard');
  }

  icono(nombre: string) {
    return this.sanitizer.bypassSecurityTrustHtml(
      `<path d="${ICONOS[nombre]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
}
