import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Unidad } from '../insumos/servicio-insumos';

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
}

export interface PaginaPlatos {
  platos: PlatoListado[];
  total: number;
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

export interface Plato {
  id: string;
  nombre: string;
  categoria: string;
  activo: boolean;
  foto: string | null;
  porciones: number;
  margenObjetivo: number;
  costos: Costos;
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

export interface DatosPlato extends DatosReceta {
  nombre: string;
  categoria: string;
  activo: boolean;
}

export interface ConsultaPlatos {
  buscar: string;
  categoria: string;
  activo: '' | 'true' | 'false';
  pagina: number;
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

/** Platos del negocio activo y su escandallo (CU-21, PC-1, PC-2, PC-3). */
@Injectable({ providedIn: 'root' })
export class ServicioPlatos {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/platos`;

  listar(consulta: ConsultaPlatos, tamano = POR_PAGINA): Observable<PaginaPlatos> {
    const { activo, ...resto } = consulta;
    return this.http.get<PaginaPlatos>(this.url, {
      params: { ...resto, tamano, ...(activo ? { activo } : {}) },
    });
  }

  /** Hasta 200 platos que coincidan, para elegir uno de una lista. */
  opciones(buscar: string): Observable<PaginaPlatos> {
    return this.listar({ buscar, categoria: '', activo: '', pagina: 1 }, MAXIMO);
  }

  ver(id: string): Observable<Plato> {
    return this.http.get<Plato>(`${this.url}/${id}`);
  }

  /** Costos de la receta que se está cargando, sin guardar. */
  calcular(receta: DatosReceta): Observable<Costos> {
    return this.http.post<Costos>(`${this.url}/calculo`, receta);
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
