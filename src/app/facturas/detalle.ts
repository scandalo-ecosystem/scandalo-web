import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { fallaDe } from '../insumos/errores';
import { cantidadConUnidad, escribirNumero, precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_UNIDAD, Unidad } from '../insumos/servicio-insumos';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Anular } from './anular';
import { Original } from './original';
import { DetalleComprobante, ESTADOS, ServicioComprobantes } from './servicio-comprobantes';

/** Detalle de un comprobante confirmado o anulado (CU-12, ID-5, RNF-12, Manual 6.5). */
@Component({
  selector: 'app-detalle-comprobante',
  imports: [Anular, Cargando, DatePipe, Icono, Original, RouterLink],
  templateUrl: './detalle.html',
  styleUrl: './detalle.scss',
  host: {
    '(document:click)': 'cerrarMenu($event)',
    '(document:keydown.escape)': 'escapar()',
  },
})
export class DetallePage {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
  private readonly boton = viewChild<ElementRef<HTMLButtonElement>>('boton');

  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  readonly estados = ESTADOS;
  readonly nombreUnidad = NOMBRE_UNIDAD;
  readonly datos = signal<DetalleComprobante | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly hecho = signal(false);
  readonly abierto = signal(false);
  readonly anulando = signal(false);
  readonly moneda = computed(() => this.negocios.activo()?.moneda ?? 'ARS');
  readonly avanzado = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
  readonly conUnidad = cantidadConUnidad;
  readonly nombre = computed(() => {
    const d = this.datos();
    return d ? `${d.tipo === 'FACTURA' ? 'Factura' : 'Remito'} ${d.numero ?? 'sin número'}` : '';
  });

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.aviso.set(null);
    this.servicio.detalle(this.id).subscribe({
      next: (d) => this.datos.set(d),
      error: (e: HttpErrorResponse) => {
        if (e.status === 409) {
          void this.router.navigate(['/facturas', this.id, 'revisar'], { replaceUrl: true });
          return;
        }
        this.datos.set(null);
        this.aviso.set(e.status === 404 ? 'No encontramos ese comprobante.' : fallaDe(e).texto);
      },
    });
  }

  importe(monto: number | null): string {
    return monto === null ? '—' : precioEnMoneda(monto, this.moneda());
  }

  cantidad(valor: number | null, unidad: Unidad | null): string {
    if (valor === null) return '—';
    return unidad ? cantidadConUnidad(valor, unidad) : escribirNumero(valor, 3);
  }

  anular(): void {
    this.abierto.set(false);
    this.anulando.set(true);
  }

  anulado(): void {
    this.hecho.set(true);
    this.cargar();
  }

  cerrarMenu(e: Event): void {
    if (!this.menu()?.nativeElement.contains(e.target as Node)) this.abierto.set(false);
  }

  escapar(): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    this.boton()?.nativeElement.focus();
  }
}
