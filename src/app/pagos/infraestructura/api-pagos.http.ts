import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiPagos } from '../aplicacion/puertos/pagos.puertos';
import {
  CuentaBancaria,
  DatosRegistroPago,
  DatosTransferencia,
  esCuentaBancaria,
  esPagoServidor,
  esRevisionComprobante,
  PagoServidor,
  RevisionComprobante,
} from '../dominio/pago';

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function respuestaInvalida(): ErrorApi {
  return new ErrorApi(500, 'ERROR_INTERNO', 'Respuesta inesperada del servidor.');
}

function cuentasDe(valor: unknown): readonly CuentaBancaria[] {
  if (!Array.isArray(valor) || !valor.every(esCuentaBancaria)) throw respuestaInvalida();
  return valor;
}

/** Adaptador HTTP de pagos (docs/contrato-api/pagos.md). El token lo agrega el interceptor. */
@Injectable({ providedIn: 'root' })
export class ApiPagosHttp implements ApiPagos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private rutaPedido(idPedido: string): string {
    if (!FORMATO_UUID.test(idPedido)) throw respuestaInvalida();
    return `${this.urlApi}/pedidos/${idPedido}`;
  }

  async elegirTransferencia(idPedido: string, idCambio: string): Promise<readonly CuentaBancaria[]> {
    const cuerpo = (await this.solicitar(
      this.http.post<unknown>(`${this.rutaPedido(idPedido)}/metodo-pago`, { idCambio, metodo: 'TRANSFERENCIA' }),
    )) as Record<string, unknown> | null;
    return cuentasDe(cuerpo?.['cuentas']);
  }

  async elegirEfectivo(idPedido: string, idCambio: string): Promise<void> {
    await this.solicitar(
      this.http.post<unknown>(`${this.rutaPedido(idPedido)}/metodo-pago`, { idCambio, metodo: 'EFECTIVO' }),
    );
  }

  async revisarComprobante(idPedido: string, comprobante: Blob, nombre: string): Promise<RevisionComprobante> {
    const formulario = new FormData();
    formulario.append('comprobante', comprobante, nombre);
    const revision = await this.solicitar(
      this.http.post<unknown>(`${this.rutaPedido(idPedido)}/comprobante/revision`, formulario),
    );
    if (!esRevisionComprobante(revision)) throw respuestaInvalida();
    return revision;
  }

  async transferencia(idPedido: string): Promise<DatosTransferencia> {
    const cuerpo = (await this.solicitar(
      this.http.get<unknown>(`${this.rutaPedido(idPedido)}/transferencia`),
    )) as Record<string, unknown> | null;
    const total = cuerpo?.['total'];
    if (typeof total !== 'string') throw respuestaInvalida();
    return { total, cuentas: cuentasDe(cuerpo?.['cuentas']) };
  }

  async registrar(idPedido: string, idCambio: string, datos: DatosRegistroPago): Promise<PagoServidor> {
    const formulario = new FormData();
    formulario.append('idCambio', idCambio);
    if (datos.mixto) formulario.append('metodo', 'MIXTO');
    formulario.append('monto', datos.monto);
    formulario.append('fecha', datos.fecha);
    formulario.append('referencia', datos.referencia);
    formulario.append('comprobante', datos.comprobante, datos.nombreComprobante);
    const cuerpo = (await this.solicitar(
      this.http.post<unknown>(`${this.rutaPedido(idPedido)}/pagos`, formulario),
    )) as Record<string, unknown> | null;
    const pago = cuerpo?.['pago'];
    if (!esPagoServidor(pago)) throw respuestaInvalida();
    return pago;
  }

  async historial(idPedido: string): Promise<readonly PagoServidor[]> {
    const cuerpo = (await this.solicitar(
      this.http.get<unknown>(`${this.rutaPedido(idPedido)}/pagos`),
    )) as Record<string, unknown> | null;
    const elementos = cuerpo?.['elementos'];
    if (!Array.isArray(elementos) || !elementos.every(esPagoServidor)) throw respuestaInvalida();
    return elementos;
  }

  private async solicitar(solicitud: Observable<unknown>): Promise<unknown> {
    try {
      return await firstValueFrom(solicitud, { defaultValue: null });
    } catch (error) {
      throw convertirErrorHttp(error);
    }
  }
}
