import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ServicioAlertas } from '../alertas/servicio-alertas';
import { NOMBRE_ROL, ServicioNegocios } from '../negocios/servicio-negocios';
import { Foto } from '../perfil/foto';
import { ServicioSesion } from '../sesion/sesion';
import { BotonTema } from '../tema/boton-tema';
import { ICONOS } from './iconos';

interface Seccion {
  ruta: string;
  texto: string;
  icono: string;
}

/** Secciones de «Administración» (Manual, sección 4); Menú va primero por pedido del equipo. */
export const SECCIONES: Seccion[] = [
  { ruta: '/menu', texto: 'Menú', icono: 'menu' },
  { ruta: '/insumos', texto: 'Insumos', icono: 'insumos' },
  { ruta: '/proveedores', texto: 'Proveedores', icono: 'proveedores' },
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
  imports: [BotonTema, Foto, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './marco.html',
  styleUrl: './marco.scss',
})
export class MarcoPage {
  protected readonly sesion = inject(ServicioSesion);
  protected readonly negocios = inject(ServicioNegocios);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  private readonly alertas = inject(ServicioAlertas);

  /** Selector de negocios del celular, abierto o cerrado. */
  readonly selectorAbierto = signal(false);

  readonly secciones = computed(() => this.permitidas(SECCIONES));
  /** Las que no están en la barra del celular se abren desde el selector de arriba. */
  readonly accesos = computed(() =>
    this.secciones().filter((s) => !this.barra().some((b) => b.ruta === s.ruta)),
  );
  /** Alertas sin leer, o vacío (AN-2). */
  readonly sinLeer = computed(() => {
    const n = this.alertas.sinLeer();
    return n > 99 ? '99+' : n ? String(n) : '';
  });
  /** El Cocinero no recibe alertas (AN-5). */
  readonly conAlertas = computed(() => this.secciones().some((s) => s.ruta === '/reportes'));
  /** Las del Cocinero entran todas. */
  readonly barra = computed(() => (this.cocinero() ? this.secciones() : BARRA));
  readonly cocinero = computed(() => this.negocios.activo()?.rol === 'COCINERO');
  /** Cambia para volver a crear la pantalla abierta con los datos del otro negocio. */
  readonly vuelta = signal(0);
  readonly usuario = this.sesion.actual;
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
    // Al entrar y al cambiar de negocio o de pantalla.
    effect(() => {
      this.negocios.activo();
      untracked(() => this.alertas.actualizar());
    });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.alertas.actualizar());
  }

  /** El Cocinero no usa Proveedores, Facturas ni Alertas (tabla 6.1). */
  private permitidas(secciones: Seccion[]): Seccion[] {
    return this.cocinero()
      ? secciones.filter((s) => !['/proveedores', '/facturas', '/reportes'].includes(s.ruta))
      : secciones;
  }

  /** SG-5: cambia de negocio y vuelve a su primera pantalla: el Dashboard o, para el Cocinero, el Menú. */
  cambiar(id: string): void {
    this.selectorAbierto.set(false);
    const cambia = id !== this.negocios.activo()?.id;
    if (cambia) this.negocios.cambiar(id);
    // Desde el Menú de un negocio al del otro, el router dejaría la misma pantalla.
    if (cambia && this.cocinero() && this.router.url.split('?')[0] === '/menu') {
      this.vuelta.update((v) => v + 1);
    }
    void this.router.navigateByUrl(this.cocinero() ? '/menu' : '/dashboard');
  }

  icono(nombre: string) {
    return this.sanitizer.bypassSecurityTrustHtml(
      `<path d="${ICONOS[nombre]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
}
