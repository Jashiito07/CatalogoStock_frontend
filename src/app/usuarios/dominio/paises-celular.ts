/**
 * Países para el celular (D-190): código de marcación de cada uno. El Cliente elige el país y
 * escribe solo su número; la app arma el número internacional. TypeScript puro (RNF-14).
 */
export interface PaisCelular {
  /** ISO 3166-1, en mayúsculas. */
  readonly iso: string;
  readonly nombre: string;
  /** Código de marcación, sin `+`. */
  readonly codigo: string;
  readonly bandera: string;
}

export const PAIS_ECUADOR = 'EC';

/** `ISO` y código. Los que comparten el `+1` van con sus códigos de área. */
const CODIGOS =
  'AF93 AL355 DE49 AD376 AO244 SA966 DZ213 AR54 AM374 AW297 AU61 AT43 AZ994 BD880 BH973 BE32 BZ501 BJ229 BY375 MM95 BO591 ' +
  'BA387 BW267 BR55 BN673 BG359 BF226 BI257 BT975 CV238 KH855 CM237 QA974 TD235 CL56 CN86 CY357 CO57 KM269 KP850 KR82 CI225 ' +
  'CR506 HR385 CU53 CW599 DK45 EC593 EG20 SV503 AE971 ER291 SK421 SI386 ES34 US1 EE372 SZ268 ET251 PH63 FI358 FJ679 FR33 ' +
  'GA241 GM220 GE995 GH233 GI350 GR30 GL299 GP590 GT502 GF594 GN224 GQ240 GW245 GY592 HT509 HN504 HK852 HU36 IN91 ID62 IQ964 ' +
  'IR98 IE353 IS354 IL972 IT39 JP81 JO962 KZ7 KE254 KG996 KI686 KW965 LA856 LS266 LV371 LB961 LR231 LY218 LI423 LT370 LU352 ' +
  'MO853 MK389 MG261 MY60 MW265 MV960 ML223 MT356 MA212 MQ596 MU230 MR222 MX52 FM691 MD373 MC377 MN976 ME382 MZ258 NA264 ' +
  'NR674 NP977 NI505 NE227 NG234 NO47 NC687 NZ64 OM968 NL31 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PF689 PL48 PT351 GB44 ' +
  'CF236 CZ420 CG242 CD243 RE262 RW250 RO40 RU7 WS685 SM378 ST239 SN221 RS381 SC248 SL232 SG65 SY963 SO252 LK94 ZA27 SD249 ' +
  'SS211 SE46 CH41 SR597 TH66 TW886 TZ255 TJ992 TL670 TG228 TO676 TN216 TM993 TR90 TV688 UA380 UG256 UY598 UZ998 VU678 VE58 ' +
  'VN84 YE967 DJ253 ZM260 ZW263 CK682 FK500 FO298 MH692 SB677 XK383 PM508 TK690 NU683 WF681 SH290';
const CON_AREA: Readonly<Record<string, readonly string[]>> = {
  DO: ['809', '829', '849'],
  PR: ['787', '939'],
  JM: ['876', '658'],
  TT: ['868'],
  BS: ['242'],
  BB: ['246'],
  AG: ['268'],
  DM: ['767'],
  GD: ['473'],
  KN: ['869'],
  LC: ['758'],
  VC: ['784'],
  VG: ['284'],
  VI: ['340'],
  BM: ['441'],
  KY: ['345'],
  AI: ['264'],
  TC: ['649'],
  SX: ['721'],
  MS: ['664'],
  GU: ['671'],
  MP: ['670'],
  AS: ['684'],
};
/** Van primero en la lista: donde viven más clientes. */
const PRIMEROS = [PAIS_ECUADOR, 'US', 'ES', 'IT'];
/** Aquí el 0 inicial es parte del número también al llamar desde fuera. */
const CONSERVAN_CERO = ['IT', 'SM', 'CI', 'CG', 'GA', 'BJ'];
/** Cuántos números tiene un celular, sin el código ni el 0 inicial, en los países más usados. */
const LARGOS: Readonly<Record<string, readonly [number, number]>> = {
  EC: [9, 9], ES: [9, 9], IT: [9, 10], CO: [10, 10], PE: [9, 9], CL: [9, 9], MX: [10, 11], AR: [10, 11], VE: [10, 10], BR: [10, 11],
  PA: [8, 8], BO: [8, 8], PY: [9, 9], UY: [8, 8], CR: [8, 8], GT: [8, 8], HN: [8, 8], SV: [8, 8], NI: [8, 8], CU: [8, 8],
  GB: [10, 10], FR: [9, 9], DE: [10, 11], PT: [9, 9], CH: [9, 9], NL: [9, 9], BE: [9, 9],
};

function orden(iso: string): number {
  const i = PRIMEROS.indexOf(iso);
  return i === -1 ? PRIMEROS.length : i;
}

/** Todos los países con `+1` tienen 10 números, con el código de área. */
const LARGO_MAS_UNO: readonly [number, number] = [10, 10];

const nombres = new Intl.DisplayNames(['es'], { type: 'region' });

function crearPais(iso: string, codigo: string): PaisCelular {
  return {
    iso,
    codigo,
    nombre: iso === 'US' ? 'Estados Unidos y Canadá' : (nombres.of(iso) ?? iso),
    bandera: String.fromCodePoint(...[...iso].map((letra) => 0x1f1a5 + letra.charCodeAt(0))),
  };
}

export const PAISES_CELULAR: readonly PaisCelular[] = [
  ...CODIGOS.split(' ').map((dato) => crearPais(dato.slice(0, 2), dato.slice(2))),
  ...Object.keys(CON_AREA).map((iso) => crearPais(iso, '1')),
].sort((a, b) => orden(a.iso) - orden(b.iso) || a.nombre.localeCompare(b.nombre, 'es'));

export function paisPorIso(iso: string): PaisCelular | undefined {
  return PAISES_CELULAR.find((p) => p.iso === iso);
}

export interface CelularSeparado {
  readonly iso: string;
  /** El número sin el código del país. */
  readonly numero: string;
}

/** Separa `+34612345678` (o `0034…`) en país y número; `null` si no empieza con un código conocido. */
export function separarCelular(texto: string): CelularSeparado | null {
  const limpio = texto.replace(/[^\d+]/g, '').replace(/^00(?=[1-9])/, '+');
  if (!limpio.startsWith('+')) return null;
  const digitos = limpio.slice(1);
  if (digitos.startsWith('1')) {
    const numero = digitos.slice(1);
    const iso = Object.keys(CON_AREA).find((clave) => CON_AREA[clave].some((area) => numero.startsWith(area)));
    return { iso: iso ?? 'US', numero };
  }
  if (digitos.startsWith('77')) return { iso: 'KZ', numero: digitos.slice(1) };
  const pais = PAISES_CELULAR.find((p) => p.iso !== 'KZ' && digitos.startsWith(p.codigo));
  return pais ? { iso: pais.iso, numero: digitos.slice(pais.codigo.length) } : null;
}

/** Arma el número internacional. Quita el 0 inicial que solo se marca dentro del país. */
export function unirCelular(iso: string, numero: string): string {
  let digitos = numero.replace(/\D/g, '');
  const pais = paisPorIso(iso);
  if (!pais || digitos === '') return '';
  if (!CONSERVAN_CERO.includes(iso)) digitos = digitos.replace(/^0/, '');
  return `+${pais.codigo}${digitos}`;
}

/** Si la cantidad de números corresponde a un celular del país (cuando se conoce). */
export function largoCorrecto(internacional: string): boolean {
  const partes = separarCelular(internacional);
  if (partes === null) return false;
  const largo = paisPorIso(partes.iso)?.codigo === '1' ? LARGO_MAS_UNO : LARGOS[partes.iso];
  return !largo || (partes.numero.length >= largo[0] && partes.numero.length <= largo[1]);
}
