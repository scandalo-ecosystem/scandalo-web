import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, combineLatest, startWith, switchMap, tap } from 'rxjs';
import { GraficoPrecios } from '../insumos/grafico-precios';
import { cantidadConUnidad, precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_UNIDAD } from '../insumos/servicio-insumos';
import { plano } from '../insumos/texto';
import { Variacion, textoVariacion } from '../insumos/variacion';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { porcentaje } from '../menu/porcentaje';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { PlanAvanzado } from '../plan/plan-avanzado';
import { Pestanas } from './pestanas';
import {
  CambioDeInsumo,
  CambioDePlato,
  Compras,
  ComprasAProveedor,
  DetalleInsumo,
  DetallePlato,
  DetalleProveedor,
  NOMBRE_PERIODO,
  NOMBRE_REPORTE,
  NO_SE_DESCARGO,
  Periodo,
  Reporte,
  ServicioReportes,
  TipoReporte,
} from './servicio-reportes';

const TIPOS: { valor: TipoReporte; texto: string; columnas: string[] }[] = [
  {
    valor: 'costos-margenes',
    texto: NOMBRE_REPORTE['costos-margenes'],
    columnas: [
      'Plato',
      'Costo al comienzo',
      'Costo',
      'Variación',
      'Margen al comienzo',
      'Margen',
      'Diferencia',
    ],
  },
  {
    valor: 'precios-insumos',
    texto: NOMBRE_REPORTE['precios-insumos'],
    columnas: ['Insumo', 'Precio al comienzo', 'Precio', 'Variación'],
  },
  {
    valor: 'compras-proveedor',
    texto: NOMBRE_REPORTE['compras-proveedor'],
    columnas: ['Proveedor', 'Monto', 'Facturas', 'Insumos', 'Variación de precios'],
  },
];

const PERIODOS = (Object.entries(NOMBRE_PERIODO) as [Periodo, string][]).map(([valor, texto]) => ({
  valor,
  texto,
}));

/** Una celda; `tono` marca si el cambio conviene o no, además del signo. */
interface Celda {
  texto: string;
  tono?: 'favorable' | 'desfavorable' | null;
}

interface Fila {
  id: string;
  nombre: string;
  /** Desde cuándo tiene datos, si no los tenía al comienzo del período. */
  desde: string | null;
  inactivo: boolean;
  celdas: Celda[];
}

type Datos = Reporte<CambioDePlato> | Reporte<CambioDeInsumo> | Compras;

interface Detalle {
  plato?: DetallePlato;
  insumo?: DetalleInsumo;
  proveedor?: DetalleProveedor;
}

const puntos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

/** `bueno` es 1 si conviene que suba y -1 si conviene que baje. */
function cambio(v: number | null, texto: string, bueno: 1 | -1): Celda {
  return { texto, tono: v ? (v * bueno > 0 ? 'favorable' : 'desfavorable') : null };
}

/** Pestaña «Reportes» (Figma 13, Manual 10.3, CU-30, CU-31, RD-2 a RD-4); plan avanzado. */
@Component({
  selector: 'app-reportes',
  imports: [
    Cargando,
    DatePipe,
    ErrorCarga,
    GraficoPrecios,
    Icono,
    Pestanas,
    PlanAvanzado,
    RouterLink,
    Variacion,
  ],
  templateUrl: './reportes.html',
  styleUrl: './reportes.scss',
})
export class ReportesPage {
  private readonly servicio = inject(ServicioReportes);
  private readonly router = inject(Router);
  private readonly negocio = inject(ServicioNegocios).activo();
  private readonly recargas = new Subject<void>();
  private readonly aperturas = new Subject<string | null>();

  readonly tipos = TIPOS;
  readonly periodos = PERIODOS;
  readonly porcentaje = porcentaje;
  readonly cantidad = cantidadConUnidad;
  readonly moneda = this.negocio?.moneda ?? 'ARS';

  readonly tipo = signal(TIPOS[0]);
  readonly periodo = signal<Periodo>('mes-actual');
  readonly datos = signal<Datos | null>(null);
  readonly error = signal(false);
  readonly buscado = signal('');
  readonly bajando = signal(false);
  readonly errorDescarga = signal(false);
  readonly noSeDescargo = NO_SE_DESCARGO;

  readonly abierta = signal<string | null>(null);
  readonly detalle = signal<Detalle | null>(null);
  readonly errorDetalle = signal(false);

  readonly compras = computed(() => {
    const d = this.datos();
    return d && 'barras' in d ? d : null;
  });
  readonly mayor = computed(() =>
    Math.max(1, ...(this.compras()?.barras ?? []).map((b) => b.monto)),
  );

  private readonly filas = computed<Fila[]>(() => {
    const filas = this.datos()?.filas ?? [];
    switch (this.tipo().valor) {
      case 'costos-margenes':
        return (filas as CambioDePlato[]).map((p) => this.filaDePlato(p));
      case 'precios-insumos':
        return (filas as CambioDeInsumo[]).map((i) => this.filaDeInsumo(i));
      case 'compras-proveedor':
        return (filas as ComprasAProveedor[]).map((c) => this.filaDeProveedor(c));
    }
  });
  readonly visibles = computed(() => {
    const t = plano(this.buscado().trim());
    return this.filas().filter((f) => plano(f.nombre).includes(t));
  });

  /** El gráfico llega hasta hoy o hasta el último día del período, si ya terminó. */
  readonly fin = computed(() =>
    Math.min(Date.now(), Date.parse(`${this.datos()?.hasta}T23:59:59`) || Date.now()),
  );
  readonly costos = computed(() =>
    (this.detalle()?.plato?.puntos ?? []).map((p) => ({ fecha: p.fecha, precio: p.costo })),
  );
  readonly margenes = computed(() =>
    (this.detalle()?.plato?.puntos ?? [])
      .filter((p) => p.margen !== null)
      .map((p) => ({ fecha: p.fecha, precio: p.margen! })),
  );

  constructor() {
    const ruta = inject(ActivatedRoute);
    combineLatest([ruta.paramMap, ruta.queryParamMap, this.recargas.pipe(startWith(undefined))])
      .pipe(
        tap(([p, q]) => {
          const tipo = TIPOS.find((t) => t.valor === p.get('tipo')) ?? TIPOS[0];
          if (tipo !== this.tipo()) this.buscado.set('');
          this.tipo.set(tipo);
          this.periodo.set(
            PERIODOS.find((x) => x.valor === q.get('periodo'))?.valor ?? 'mes-actual',
          );
          this.datos.set(null);
          this.error.set(false);
          this.errorDescarga.set(false);
          this.abrir(null);
        }),
        // Con el plan básico se ve el aviso y no se pide nada: el backend respondería 403.
        switchMap(() =>
          this.negocio?.plan !== 'AVANZADO'
            ? EMPTY
            : this.servicio.ver<Datos>(this.tipo().valor, this.periodo()).pipe(
                catchError(() => {
                  this.error.set(true);
                  return EMPTY;
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.datos.set(d));

    this.aperturas
      .pipe(
        switchMap((id) =>
          id === null
            ? EMPTY
            : this.servicio.detalle<never>(this.tipo().valor, id, this.periodo()).pipe(
                catchError(() => {
                  this.errorDetalle.set(true);
                  return EMPTY;
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => {
        const clave = { 'costos-margenes': 'plato', 'precios-insumos': 'insumo' } as const;
        const tipo = this.tipo().valor;
        this.detalle.set({ [tipo === 'compras-proveedor' ? 'proveedor' : clave[tipo]]: d });
      });
  }

  recargar(): void {
    this.recargas.next();
  }

  elegirPeriodo(periodo: string): void {
    void this.router.navigate([], { queryParams: { periodo } });
  }

  /** Baja el reporte entero, aunque el buscador esté mostrando una parte (RD-4). */
  descargar(): void {
    if (this.bajando()) return;
    this.bajando.set(true);
    this.errorDescarga.set(false);
    this.servicio.descargar(this.tipo().valor, this.periodo()).subscribe({
      next: () => this.bajando.set(false),
      error: () => {
        this.bajando.set(false);
        this.errorDescarga.set(true);
      },
    });
  }

  alternar(id: string): void {
    this.abrir(this.abierta() === id ? null : id);
  }

  /** También sirve para reintentar. */
  abrir(id: string | null): void {
    this.abierta.set(id);
    this.detalle.set(null);
    this.errorDetalle.set(false);
    this.aperturas.next(id);
  }

  precio(v: number): string {
    return precioEnMoneda(v, this.moneda);
  }

  private filaDePlato(p: CambioDePlato): Fila {
    const margen = (v: number | null) => ({ texto: v === null ? '—' : porcentaje(v) });
    const diferencia = p.variacionMargen;
    return {
      ...p,
      inactivo: !p.activo,
      celdas: [
        { texto: this.precio(p.costoInicial) },
        { texto: this.precio(p.costoFinal) },
        cambio(p.variacionCosto, textoVariacion(p.variacionCosto), -1),
        margen(p.margenInicial),
        margen(p.margenFinal),
        cambio(diferencia, diferencia === null ? '—' : `${puntos.format(diferencia)} pts`, 1),
      ],
    };
  }

  private filaDeInsumo(i: CambioDeInsumo): Fila {
    const precio = (v: number) => ({ texto: `${this.precio(v)} / ${NOMBRE_UNIDAD[i.unidad]}` });
    return {
      ...i,
      inactivo: false,
      celdas: [
        precio(i.inicial),
        precio(i.ultimo),
        cambio(i.variacion, textoVariacion(i.variacion), -1),
      ],
    };
  }

  private filaDeProveedor(c: ComprasAProveedor): Fila {
    return {
      ...c,
      desde: null,
      inactivo: false,
      celdas: [
        { texto: this.precio(c.monto) },
        { texto: String(c.facturas) },
        { texto: String(c.insumos) },
        cambio(c.variacion, textoVariacion(c.variacion), -1),
      ],
    };
  }
}
