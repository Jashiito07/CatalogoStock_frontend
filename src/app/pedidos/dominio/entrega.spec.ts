import { DELIVERY_INICIAL, ENTREGA_VACIA, erroresEntrega, esEntregaServidor, limpiarEntrega } from './entrega';

const EN_PORTOVIEJO = { costo: '1.50', ciudad: 'Portoviejo' };

describe('Forma de entrega (D-195 a D-197)', () => {
  it('exige elegir, y lo que cada una necesita', () => {
    expect(erroresEntrega(ENTREGA_VACIA, DELIVERY_INICIAL, null)?.tipo).toBeDefined();
    expect(erroresEntrega({ ...ENTREGA_VACIA, tipo: 'RETIRO' }, EN_PORTOVIEJO, 'Quito')).toBeNull();
    const delivery = { ...ENTREGA_VACIA, tipo: 'DELIVERY' } as const;
    expect(erroresEntrega(delivery, EN_PORTOVIEJO, null)?.direccion).toBeDefined();
    expect(erroresEntrega({ ...delivery, ubicacionPorWhatsapp: true }, EN_PORTOVIEJO, null)).toBeNull();
    const encomienda = { ...ENTREGA_VACIA, tipo: 'ENCOMIENDA' } as const;
    expect(erroresEntrega(encomienda, EN_PORTOVIEJO, null)?.destino).toBeDefined();
    expect(erroresEntrega({ ...encomienda, destino: 'Loja', transporte: 'x' }, EN_PORTOVIEJO, null)?.transporte).toBeDefined();
    expect(erroresEntrega({ ...encomienda, destino: 'Loja' }, EN_PORTOVIEJO, null)).toBeNull();
  });

  it('el delivery para otra persona es solo en la ciudad del vendedor', () => {
    const delivery = { ...ENTREGA_VACIA, tipo: 'DELIVERY', ubicacionPorWhatsapp: true } as const;
    expect(erroresEntrega(delivery, EN_PORTOVIEJO, ' portoviéjo ')).toBeNull();
    expect(erroresEntrega(delivery, EN_PORTOVIEJO, 'Quito')?.tipo).toContain('solo en Portoviejo');
    // Sin conocer la ciudad decide el servidor.
    expect(erroresEntrega(delivery, DELIVERY_INICIAL, 'Quito')).toBeNull();
  });

  it('manda solo lo de la forma elegida y valida lo que responde el servidor', () => {
    const lleno = { tipo: 'ENCOMIENDA', direccion: 'Calle 1', ubicacionPorWhatsapp: true, destino: ' Loja ', transporte: ' ' } as const;
    expect(limpiarEntrega(lleno)).toEqual({ tipo: 'ENCOMIENDA', direccion: null, ubicacionPorWhatsapp: false, destino: 'Loja', transporte: null });
    expect(esEntregaServidor(undefined)).toBe(true);
    expect(esEntregaServidor({ ...limpiarEntrega(lleno), costoEncomienda: '4.50' })).toBe(true);
    expect(esEntregaServidor({ ...limpiarEntrega(lleno), tipo: 'DRON', costoEncomienda: null })).toBe(false);
  });
});
