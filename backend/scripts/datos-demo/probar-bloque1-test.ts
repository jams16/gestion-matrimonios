import { conectar } from './conexion';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';

/** Prueba exclusiva en la base de test; nunca confirma la transacción. */
async function main() {
  const config = leerConfiguracion(process.argv.slice(2));
  if (config.base !== 'gestion_matrimonios_test') throw new Error('Esta prueba solo acepta gestion_matrimonios_test.');
  const cliente = await conectar(config);
  const ids = matrimoniosDemo.map((_, i) => idDemo(config.idWp, 'proyecto', i));
  try {
    const previos = await cliente.query('SELECT "idProyecto" FROM public.gp_proyecto WHERE "idProyecto" = ANY($1::uuid[])', [ids]);
    if (previos.rows.length) throw new Error('Hay datos demo previos; la prueba no los modifica.');
    await cliente.query('BEGIN');
    try {
      const datos = await crearProyectosYEdt(cliente, config.idWp);
      if (datos.length !== 6) throw new Error('No se generaron los seis contextos.');
      const resumen = await cliente.query(`SELECT count(*)::int AS total FROM public.gp_matrimonio WHERE id_proyecto = ANY($1::uuid[])`, [ids]);
      if (resumen.rows[0]?.total !== 6) throw new Error('No se encontraron seis matrimonios en la transacción.');
      const fases = await cliente.query(`SELECT f.codigo, p.id_pm FROM public.gp_proyecto p JOIN public.gp_fase_proyecto f ON f.id_fase_proyecto = p.id_fase_proyecto WHERE p."idProyecto" = ANY($1::uuid[])`, [ids]);
      if (fases.rows.length !== 6 || new Set(fases.rows.map((f) => f.codigo)).size !== 6 || fases.rows.some((f) => f.id_pm !== config.idWp)) throw new Error('Las fases o el propietario no coinciden.');
      const invalidos = await cliente.query(`SELECT count(*)::int AS total FROM public.gp_edt_matrimonio_elemento hijo
        JOIN public.gp_edt_matrimonio edt ON edt.id_edt_matrimonio = hijo.id_edt_matrimonio
        JOIN public.gp_matrimonio matrimonio ON matrimonio.id_matrimonio = edt.id_matrimonio
        LEFT JOIN public.gp_edt_matrimonio_elemento padre ON padre.id_edt_matrimonio_elemento = hijo.id_edt_matrimonio_elemento_padre
        WHERE matrimonio.id_proyecto = ANY($1::uuid[]) AND hijo.id_edt_matrimonio_elemento_padre IS NOT NULL
        AND (padre.id_edt_matrimonio_elemento IS NULL OR padre.id_edt_matrimonio <> hijo.id_edt_matrimonio)`, [ids]);
      if (invalidos.rows[0]?.total !== 0) throw new Error('Hay elementos EDT con padres inválidos.');
      console.log(`Prueba de inserción: ${datos.length} matrimonios y ${datos.reduce((n, d) => n + d.elementosEdt.length, 0)} elementos EDT.`);
    } finally {
      await cliente.query('ROLLBACK');
    }
    const despues = await cliente.query('SELECT "idProyecto" FROM public.gp_proyecto WHERE "idProyecto" = ANY($1::uuid[])', [ids]);
    if (despues.rows.length) throw new Error('Se detectaron proyectos demo tras el rollback.');
    console.log('Rollback comprobado: no permanecen los proyectos de la prueba.');
  } finally {
    await cliente.end();
  }
}
void main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
