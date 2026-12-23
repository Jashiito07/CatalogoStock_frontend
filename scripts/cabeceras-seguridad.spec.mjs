// Pruebas de las cabeceras de seguridad (D-204, `npm run test:scripts`).
import { describe, expect, it } from 'vitest';

import { cabecerasSeguridad, textoCsp } from './cabeceras-seguridad.mjs';

describe('cabeceras de seguridad (D-204)', () => {
  it('la CSP solo admite código propio: ni en línea, ni eval, ni de otros sitios', () => {
    const scripts = textoCsp()
      .split('; ')
      .find((d) => d.startsWith('script-src '));
    expect(scripts).toBe("script-src 'self' 'wasm-unsafe-eval'");
    expect(textoCsp()).toContain("connect-src 'self';");
    expect(textoCsp()).toContain("frame-ancestors 'none'");
    expect(textoCsp()).not.toMatch(/https?:|\*/);
  });

  it('por defecto bloquea; con soloAviso solo avisa', () => {
    expect(cabecerasSeguridad()).toHaveProperty('Content-Security-Policy');
    const aviso = cabecerasSeguridad({ soloAviso: true });
    expect(aviso).toHaveProperty('Content-Security-Policy-Report-Only');
    expect(aviso).not.toHaveProperty('Content-Security-Policy');
  });

  it('HSTS de un año y las cabeceras de antes', () => {
    expect(cabecerasSeguridad()).toMatchObject({
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    });
  });
});
