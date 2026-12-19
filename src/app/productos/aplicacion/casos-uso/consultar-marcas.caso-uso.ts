import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { Marca } from '../../dominio/marca';
import { CatalogoLocal } from '../puertos/catalogo-local.puerto';
import { SincronizarCatalogo } from './sincronizar-catalogo.caso-uso';

/**
 * Marcas activas con su color, del catálogo guardado (RF-CAT-02, RF-CAT-05, D-43). Funcionan
 * sin conexión; la primera vez descargan el catálogo si hay conexión.
 */
export class ConsultarMarcas {
  constructor(
    private readonly catalogo: CatalogoLocal,
    private readonly sincronizar: SincronizarCatalogo,
    private readonly conectividad: Conectividad,
  ) {}

  async ejecutar(): Promise<readonly Marca[]> {
    if ((await this.catalogo.actualizadoEn()) === null) {
      if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
      await this.sincronizar.ejecutar();
    }
    return this.catalogo.listarMarcas();
  }
}
