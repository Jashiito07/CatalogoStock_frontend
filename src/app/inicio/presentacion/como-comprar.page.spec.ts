import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { EstadoDelivery } from '../../carrito/presentacion/estado-delivery';
import { Delivery, DELIVERY_INICIAL } from '../../pedidos/dominio/entrega';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { ComoComprarPage } from './como-comprar.page';

describe('ComoComprarPage (RF-CAT-06, D-206)', () => {
  const delivery = signal<Delivery>(DELIVERY_INICIAL);

  function abrir(): string {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: EstadoDelivery, useValue: { delivery, cargar: async () => undefined } }],
    });
    TestBed.overrideComponent(ComoComprarPage, {
      remove: { imports: [BarraPestanasComponent] },
      add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    const fixture = TestBed.createComponent(ComoComprarPage);
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('explica los pasos, las formas de entrega y las de pago que existen', () => {
    const texto = abrir();
    for (const parte of ['Crear pedido', 'Delivery', 'Encomienda', 'Transferencia', 'Efectivo al recibir']) {
      expect(texto).toContain(parte);
    }
  });

  it('muestra el costo y la ciudad del delivery que configuró el Vendedor', () => {
    delivery.set({ costo: '2.25', ciudad: 'Calceta' });
    expect(abrir()).toContain('Cuesta $2.25 y se suma al total. Solo en Calceta.');
  });

  it('RN-01: aclara que el comprobante no confirma el pedido', () => {
    expect(abrir()).toContain('Subir el comprobante no confirma el pedido');
  });

  it('no promete lo que aún no existe: PayPhone, tarjeta ni abono (DEC-03)', () => {
    expect(abrir()).not.toMatch(/payphone|tarjeta|abono|separa|50 ?%/i);
  });
});
