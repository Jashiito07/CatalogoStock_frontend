import { VistaEstado, VistaMarca, VistaProducto } from '../../compartido/presentacion/vistas';
import { Marca, ResumenMarca, textoLegibleSobre } from '../dominio/marca';
import {
  Disponibilidad,
  etiquetaDisponibilidad,
  imagenPrincipal,
  precioEnTexto,
  Producto,
} from '../dominio/producto';

const ESTADO_POR_DISPONIBILIDAD: Readonly<Record<Disponibilidad, Pick<VistaEstado, 'icono' | 'tipo'>>> = {
  DISPONIBLE: { icono: 'pi pi-check-circle', tipo: 'ok' },
  AGOTADO: { icono: 'pi pi-ban', tipo: 'mal' },
  PENDIENTE_REPOSICION: { icono: 'pi pi-clock', tipo: 'warn' },
};

/** Marca con sus colores ya resueltos; el texto es el que calculó el servidor (RNF-11). */
export function aVistaMarca(marca: ResumenMarca | Marca): VistaMarca {
  return {
    id: marca.id,
    nombre: marca.nombre,
    color: marca.color,
    texto: textoLegibleSobre(marca.color, marca.textoSobreColor),
    acento: marca.colorAcento,
    textoAcento:
      marca.colorAcento === null
        ? null
        : textoLegibleSobre(marca.colorAcento, marca.textoSobreAcento),
  };
}

/** Disponibilidad con texto, ícono y tono; los tres estados se muestran, ninguno se oculta (RN-09). */
export function aVistaEstado(disponibilidad: Disponibilidad): VistaEstado {
  return { texto: etiquetaDisponibilidad(disponibilidad), ...ESTADO_POR_DISPONIBILIDAD[disponibilidad] };
}

/** Miniatura para la tarjeta y foto para el detalle (F4, D-80). */
function fuentesDeImagen(
  producto: Producto,
): Pick<VistaProducto, 'imagenUrl' | 'imagenDetalleUrl' | 'imagenDetalleRemota'> {
  const imagen = imagenPrincipal(producto);
  if (imagen === null) return { imagenUrl: null, imagenDetalleUrl: null, imagenDetalleRemota: null };
  return {
    imagenUrl: imagen.srcMiniatura ?? imagen.urlMiniatura ?? imagen.url,
    imagenDetalleUrl: imagen.srcDetalle ?? imagen.url,
    imagenDetalleRemota: imagen.url,
  };
}

/** Producto del dominio → datos de las tarjetas y de la hoja. Solo muestra, no calcula. */
export function aVistaProducto(producto: Producto): VistaProducto {
  return {
    id: producto.id,
    nombre: producto.nombre,
    precio: precioEnTexto(producto.precio),
    descripcion: producto.descripcion,
    ...fuentesDeImagen(producto),
    marca: aVistaMarca(producto.marca),
    estado: aVistaEstado(producto.disponibilidad),
    atenuado: producto.disponibilidad === 'AGOTADO',
  };
}
