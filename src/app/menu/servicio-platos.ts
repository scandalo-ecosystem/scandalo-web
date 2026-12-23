import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Unidad } from '../insumos/servicio-insumos';

/** Contra el margen objetivo, con los cortes de las alertas. */
export type Nivel = 'EN_RANGO' | 'BAJO' | 'CRITICO';

/** En porcentajes. */
export interface Margen {
  real: number;
  foodCost: number;
  /** null mientras falta el margen objetivo. */
  nivel: Nivel | null;
}

/** Al Cocinero le llegan solo `id`, `nombre`, `categoria`, `foto` y `conReceta` (PC-7). */
export interface PlatoListado {
  id: string;
  nombre: string;
  categoria: string;
  activo: boolean;
  /** Enlace temporal, o null. */
  foto: string | null;
  /** null sin receta o si a un insumo le falta el precio. */
  costoPorPorcion: number | null;
  conReceta: boolean;
  precioCarta: number | null;
  /** null si falta el costo o el precio. */
  margen: Margen | null;
}

export interface PaginaPlatos {
  platos: PlatoListado[];
  total: number;
  /** Nombre del insumo por el que se filtró. */
  insumo?: string | null;
}

/** Un plato de los paneles de menor y mayor margen. */
export interface PlatoDestacado {
  id: string;
  nombre: string;
  foto: string | null;
  margen: Margen;
}

export interface PanelesDeMargen {
  menores: PlatoDestacado[];
  mayores: PlatoDestacado[];
}

export interface ItemCosteado {
  ingredienteId: string;
  nombre: string;
  unidadInsumo: Unidad;
  /** Costo vigente por unidad del insumo; null si no tiene. */
  precio: number | null;
  cantidad: number | null;
  unidad: Unidad;
  merma: number;
  neta: number | null;
  costo: number | null;
  /** Porcentaje del costo del plato. */
  peso: number | null;
}

export interface Costos {
  costo: number | null;
  costoPorPorcion: number | null;
  precioSugerido: number | null;
  items: ItemCosteado[];
}

/** Los costos con el margen de hoy y el del precio que se está probando. */
export interface Calculo extends Costos {
  margen: Margen | null;
  simulado: Margen | null;
  /** Puntos de margen del precio probado contra el de hoy. */
  diferencia: number | null;
}

export interface Plato {
  id: string;
  nombre: string;
  categoria: string;
  activo: boolean;
  foto: string | null;
  porciones: number;
  margenObjetivo: number;
  costos: Costos;
  precioCarta: number | null;
  /** Cuándo cambió por última vez el precio de carta. */
  precioDesde: string | null;
  margen: Margen | null;
  /** Del costo por porción en 30 días, en porcentaje; null si no tiene costo. */
  variacion: number | null;
}

/** Lo que recibe el Cocinero de un plato, por orden alfabético de insumo (PC-7). */
export interface Receta {
  id: string;
  nombre: string;
  categoria: string;
  foto: string | null;
  porciones: number;
  items: {
    nombre: string;
    cantidad: number;
    unidad: Unidad;
    /** Lo que queda después de la merma; null si el insumo no tiene. */
    limpia: number | null;
  }[];
}

/** Platos que se recalculan si cambian unos insumos: cuántos y los primeros nombres. */
export interface PlatosAfectados {
  total: number;
  nombres: string[];
}

/** Los números van como texto con punto decimal; null si falta o está mal escrito. */
export interface DatosReceta {
  porciones: string | null;
  margenObjetivo: string | null;
  items: {
    ingredienteId: string;
    cantidad: string | null;
    unidad: Unidad;
    merma: string | null;
  }[];
}

export interface DatosCalculo extends DatosReceta {
  precioCarta: number | null;
  precioNuevo: string | null;
}

export interface DatosPlato extends DatosReceta {
  nombre: string;
  categoria: string;
  activo: boolean;
}

export interface ConsultaPlatos {
  buscar: string;
  categoria: string;
  activo: '' | 'true' | 'false';
  /** Por margen deja solo los platos que lo tienen; vacío es por nombre. */
  orden: '' | 'margen_asc' | 'margen_desc';
  pagina: number;
  /** Solo los platos que usan este insumo. */
  insumo?: string;
}

export const POR_PAGINA = 8;
const MAXIMO = 200;

export const CATEGORIAS: { valor: string; texto: string }[] = [
  { valor: 'ENTRADAS', texto: 'Entradas' },
  { valor: 'PRINCIPALES', texto: 'Platos principales' },
  { valor: 'GUARNICIONES', texto: 'Guarniciones' },
  { valor: 'POSTRES', texto: 'Postres' },
  { valor: 'BEBIDAS', texto: 'Bebidas' },
  { valor: 'OTROS', texto: 'Otros' },
];

export const NOMBRE_CATEGORIA: Record<string, string> = Object.fromEntries(
  CATEGORIAS.map((c) => [c.valor, c.texto]),
);

/** Platos del negocio activo y su escandallo (CU-21, CU-23, PC-1, PC-2, PC-3, PC-5). */
@Injectable({ providedIn: 'root' })
export class ServicioPlatos {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/platos`;

  listar(consulta: ConsultaPlatos, tamano = POR_PAGINA): Observable<PaginaPlatos> {
    const { activo, insumo, ...resto } = consulta;
    return this.http.get<PaginaPlatos>(this.url, {
      params: { ...resto, tamano, ...(activo ? { activo } : {}), ...(insumo ? { insumo } : {}) },
    });
  }

  /** Hasta 200 platos que coincidan, para elegir uno de una lista. */
  opciones(buscar: string): Observable<PaginaPlatos> {
    return this.listar({ buscar, categoria: '', activo: '', orden: '', pagina: 1 }, MAXIMO);
  }

  ver(id: string): Observable<Plato> {
    return this.http.get<Plato>(`${this.url}/${id}`);
  }

  /** El mismo plato, como lo recibe el Cocinero. */
  receta(id: string): Observable<Receta> {
    return this.http.get<Receta>(`${this.url}/${id}`);
  }

  /** Los activos con menor y con mayor margen. */
  margenes(): Observable<PanelesDeMargen> {
    return this.http.get<PanelesDeMargen>(`${this.url}/margenes`);
  }

  /** Por POST: una factura puede traer cientos de insumos. */
  afectados(insumos: string[]): Observable<PlatosAfectados> {
    return this.http.post<PlatosAfectados>(`${this.url}/afectados`, { insumos });
  }

  cambiarPrecio(id: string, precio: string): Observable<Plato> {
    return this.http.put<Plato>(`${this.url}/${id}/precio-carta`, { precio });
  }

  /** Costos y márgenes de lo que se está cargando, sin guardar. */
  calcular(datos: DatosCalculo): Observable<Calculo> {
    return this.http.post<Calculo>(`${this.url}/calculo`, datos);
  }

  guardar(id: string | null, datos: DatosPlato): Observable<Plato> {
    return id
      ? this.http.put<Plato>(`${this.url}/${id}`, datos)
      : this.http.post<Plato>(this.url, datos);
  }

  duplicar(id: string): Observable<Plato> {
    return this.http.post<Plato>(`${this.url}/${id}/duplicar`, null);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  cambiarFoto(id: string, foto: Blob): Observable<{ foto: string | null }> {
    const cuerpo = new FormData();
    cuerpo.append('foto', foto, 'foto');
    return this.http.put<{ foto: string | null }>(`${this.url}/${id}/foto`, cuerpo);
  }

  quitarFoto(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}/foto`);
  }
}
