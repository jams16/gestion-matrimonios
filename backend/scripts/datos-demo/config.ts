import { createHash } from 'node:crypto';

/** Identificadores deterministas exclusivos del conjunto y del propietario. */
export function idDemo(idWp: number, tipo: string, clave: string | number): string {
  const bytes = createHash('sha256')
    .update(`weddingapp:datos-demo:v1:${idWp}:${tipo}:${clave}`, 'utf8')
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type ConfigDemo = { idWp: number; base: string };

/** No muestra la URL de conexión ni acepta una base de destino implícita. */
export function leerConfiguracion(args: string[]): ConfigDemo {
  const opciones = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(wp|base)=(.+)$/.exec(arg);
    if (!match || opciones.has(match[1])) {
      throw new Error(`Parámetro inválido o duplicado: ${arg}`);
    }
    opciones.set(match[1], match[2]);
  }
  const idWp = Number(opciones.get('wp'));
  const base = opciones.get('base')?.trim();
  if (!Number.isSafeInteger(idWp) || idWp <= 0 || !base) {
    throw new Error('Indica --wp=<id numérico> y --base=<nombre de la base>.');
  }
  return { idWp, base };
}

/** Fecha civil de Lima, representada sin depender de la zona del equipo. */
export function hoyLima(instante = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instante);
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value;
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

export const matrimoniosDemo = [
  { fase: 'BORRADOR', pareja: ['Andrea Salazar', 'Sebastián Rivas'], dias: 540, presupuesto: 48000 },
  { fase: 'INICIO', pareja: ['Lucía Paredes', 'Diego Valdivia'], dias: 420, presupuesto: 56000 },
  { fase: 'PLANIFICACION', pareja: ['Valeria Cárdenas', 'Martín Torres'], dias: 270, presupuesto: 72000 },
  { fase: 'MONITOREO_Y_CONTROL', pareja: ['Camila Núñez', 'Gabriel Mendoza'], dias: 65, presupuesto: 85000 },
  { fase: 'EJECUCION', pareja: ['Mariana Flores', 'Joaquín Cabrera'], dias: 0, presupuesto: 94000 },
  { fase: 'CIERRE', pareja: ['Paola Guerrero', 'Adrián Vega'], dias: -30, presupuesto: 68000 },
] as const;
