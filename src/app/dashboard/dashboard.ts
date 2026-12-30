import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap } from 'rxjs';
import { ICONO_ALERTA, accesoA } from '../alertas/acceso';
import { cuando } from '../alertas/alertas';
import { Alerta, ServicioAlertas } from '../alertas/servicio-alertas';
import { GraficoPrecios } from '../insumos/grafico-precios';
import { precioEnMoneda } from '../insumos/numeros';
import { textoVariacion } from '../insumos/variacion';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { MargenReal } from '../menu/margen';
import { porcentaje } from '../menu/porcentaje';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Dashboard, Indicador, ServicioDashboard } from './servicio-dashboard';

const PERIODOS = [
  { dias: 30, texto: 'Últimos 30 días' },
  { dias: 90, texto: 'Últimos 90 días' },
  { dias: 180, texto: 'Últimos 6 meses' },
  { dias: 365, texto: 'Últimos 12 meses' },
];

/** Recomendaciones que se ven sin «Ver todas» (Figma 04). */
const RECOMENDACIONES = 2;

interface Tarjeta {
  nombre: string;
  icono: string;
  valor: string;
  /** null si no hay con qué comparar. */
  variacion: string | null;
  favorable: boolean | null;
}

interface Recomendacion {
  clave: string;
  icono: string;
  foto: string | null;
  texto: string;
  fuerte: string;
  accion: string;
  /** Para que cada enlace se distinga sin ver la tarjeta. */
  de: string;
  ruta: string[];
  parametros?: Record<string, string>;
  estado?: { precioNuevo: number };
}

const signo = (v: number) => (v > 0 ? '+' : '');

/** Primera pantalla del Dueño y del Encargado (Figma 04, Manual 5, CU-29, RD-1). */
@Component({
  selector: 'app-dashboard',
  imports: [Cargando, DatePipe, ErrorCarga, GraficoPrecios, Icono, MargenReal, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class DashboardPage {
  private readonly servicio = inject(ServicioDashboard);
  private readonly alertas = inject(ServicioAlertas);
  private readonly consultas = new Subject<void>();
  readonly negocios = inject(ServicioNegocios);

  readonly periodos = PERIODOS;
  readonly iconos = ICONO_ALERTA;
  readonly severidades = { CRITICAL: 'Alta', WARNING: 'Media', INFO: 'Baja' };
  readonly cuando = cuando;
  readonly variacion = textoVariacion;

  readonly dias = signal(30);
  readonly datos = signal<Dashboard | null>(null);
  readonly error = signal(false);
  readonly cargando = signal(true);
  readonly todas = signal(false);
  readonly sinFoto = signal<string[]>([]);

  readonly periodo = computed(() =>
    PERIODOS.find((p) => p.dias === this.dias())!.texto.toLowerCase(),
  );
  readonly sinDatos = computed(() => {
    const d = this.datos();
    return !!d && !d.conInsumos && !d.conPlatos;
  });

  readonly tarjetas = computed<Tarjeta[]>(() => {
    const i = this.datos()?.indicadores;
    if (!i) return [];
    const precio = (v: number) => this.precio(v);
    return [
      tarjeta('Food cost promedio', 'grafico', i.foodCost, porcentaje, enPuntos, -1),
      tarjeta('Costo promedio por plato', 'costo', i.costo, precio, textoVariacion, -1),
      tarjeta('Precio promedio de venta', 'precio', i.precio, precio, textoVariacion, 1),
      tarjeta('Platos analizados', 'plato', i.platos, String, (v) => signo(v) + v, 1),
    ];
  });

  /** El gráfico espera fechas de acá: «2026-06-10» solo sería medianoche en Londres. */
  readonly puntos = computed(() =>
    (this.datos()?.evolucion ?? []).map((p) => ({
      fecha: `${p.dia}T00:00:00`,
      precio: p.variacion,
    })),
  );
  readonly hasta = computed(() => Date.parse(this.puntos().at(-1)?.fecha ?? ''));

  /** Las de precio y las de insumos se alternan, así se ven de las dos. */
  readonly recomendaciones = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const precios = d.precios.map<Recomendacion>((p) => ({
      clave: `p${p.id}`,
      icono: 'menu',
      foto: p.foto,
      texto: `Tu ${p.nombre} podría llegar a su margen objetivo del ${porcentaje(p.margenObjetivo)}`,
      fuerte: `con un precio de ${this.precio(p.precioSugerido)}.`,
      accion: 'Ver simulación',
      de: p.nombre,
      ruta: ['/menu', p.id],
      estado: { precioNuevo: p.precioSugerido },
    }));
    const insumos = d.aumentos.map<Recomendacion>((a) => ({
      clave: `i${a.id}`,
      icono: 'insumos',
      foto: null,
      texto: `${a.nombre} aumentó ${porcentaje(a.variacion)} en 30 días,`,
      fuerte: `afecta ${a.platos} ${a.platos === 1 ? 'plato' : 'platos'}.`,
      accion: 'Revisar platos',
      de: a.nombre,
      ruta: ['/menu'],
      parametros: { insumo: a.id },
    }));
    return Array.from({ length: Math.max(precios.length, insumos.length) }, (_, i) => [
      precios[i],
      insumos[i],
    ])
      .flat()
      .filter((r) => !!r);
  });
  readonly visibles = computed(() =>
    this.todas() ? this.recomendaciones() : this.recomendaciones().slice(0, RECOMENDACIONES),
  );
  readonly hayMas = computed(() => this.recomendaciones().length > RECOMENDACIONES);

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio.ver(this.dias()).pipe(
            catchError(() => {
              this.error.set(true);
              this.cargando.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => {
        this.cargando.set(false);
        this.datos.set(d);
      });
    // Al abrir y al cambiar de negocio, que deja en esta misma pantalla.
    const negocio = computed(() => this.negocios.activo()?.id);
    effect(() => {
      if (!negocio()) return;
      untracked(() => {
        this.datos.set(null);
        this.todas.set(false);
        this.recargar();
      });
    });
  }

  recargar(): void {
    this.error.set(false);
    this.cargando.set(true);
    this.consultas.next();
  }

  elegirPeriodo(dias: string): void {
    this.dias.set(Number(dias));
    this.recargar();
  }

  precio(v: number): string {
    return precioEnMoneda(v, this.negocios.activo()?.moneda ?? 'ARS');
  }

  acceso(a: Alerta) {
    return accesoA(a, this.negocios.activo()?.plan === 'AVANZADO');
  }

  /** Ir a corregirla la da por leída, como en la bandeja; si falla, no molesta. */
  abrir(a: Alerta): void {
    if (!a.leida) this.alertas.marcar(a.id, false).subscribe({ error: () => undefined });
  }
}

const puntos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const enPuntos = (v: number) => `${puntos.format(v)} pts`;

/** `bueno` es 1 si conviene que suba y -1 si conviene que baje. */
function tarjeta(
  nombre: string,
  icono: string,
  i: Indicador,
  valor: (v: number) => string,
  variacion: (v: number) => string,
  bueno: 1 | -1,
): Tarjeta {
  return {
    nombre,
    icono,
    valor: i.valor === null ? '—' : valor(i.valor),
    variacion: i.variacion === null ? null : variacion(i.variacion),
    favorable: i.variacion ? i.variacion * bueno > 0 : null,
  };
}
