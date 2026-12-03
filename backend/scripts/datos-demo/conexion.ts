import 'dotenv/config';
import { ConfigDemo } from './config';

type Resultado = { rows: Array<Record<string, any>>; rowCount: number | null };
export type ClienteDemo = {
  connect(): Promise<void>;
  end(): Promise<void>;
  query(sql: string, valores?: unknown[]): Promise<Resultado>;
};
const { Client } = require('pg') as { Client: new (opciones: { connectionString: string }) => ClienteDemo };

/** Verifica la base real del servidor antes de permitir cualquier escritura. */
export async function conectar(config: ConfigDemo): Promise<ClienteDemo> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no está configurada.');
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  try {
    const actual = await cliente.query('SELECT current_database() AS base');
    if (actual.rows[0]?.base !== config.base) {
      throw new Error(`La base conectada no coincide con --base=${config.base}.`);
    }
    return cliente;
  } catch (error) {
    await cliente.end();
    throw error;
  }
}

export async function validarWeddingPlanner(cliente: ClienteDemo, idWp: number): Promise<void> {
  const resultado = await cliente.query(
    'SELECT 1 FROM public.au_usuario WHERE id_usuario = $1 AND tipo_usuario = $2 AND es_activo = true',
    [idWp, 'PROJECT_MANAGER'],
  );
  if (!resultado.rowCount) throw new Error('El Wedding Planner indicado no existe o está inactivo.');
}

export async function enTransaccion<T>(cliente: ClienteDemo, operacion: () => Promise<T>): Promise<T> {
  await cliente.query('BEGIN');
  try {
    const resultado = await operacion();
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  }
}
