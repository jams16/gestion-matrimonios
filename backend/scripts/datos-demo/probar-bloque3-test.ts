import { conectar } from './conexion';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { crearCronogramasDemo } from './bloque2-cronograma-timing';
import { crearProveedoresDemo, directorioBase } from './bloque3-proveedores';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';

async function main() {
  const config=leerConfiguracion(process.argv.slice(2));
  if(config.base!=='gestion_matrimonios_test')throw new Error('Solo se permite gestion_matrimonios_test.');
  const cliente=await conectar(config);
  const proyectos=matrimoniosDemo.map((_,i)=>idDemo(config.idWp,'proyecto',i));
  const proveedores=directorioBase.flatMap((c)=>c.nombres.map((_,i)=>idDemo(config.idWp,`b3-proveedor-${c.codigo}`,i)));
  try {
    const previos=await cliente.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[])',[proyectos,proveedores]);
    if(previos.rows.length)throw new Error('Existen registros demo previos; la prueba no los modifica.');
    await cliente.query('BEGIN');
    try {
      const matrimonios=await crearProyectosYEdt(cliente,config.idWp);
      const cronogramas=await crearCronogramasDemo(cliente,matrimonios);
      const resultado=await crearProveedoresDemo(cliente,matrimonios,cronogramas);
      if(resultado.proveedores.length!==48)throw new Error('El directorio no tiene 48 proveedores.');
      const servicios=resultado.proveedores.flatMap((p)=>p.servicios);
      if(servicios.length<48||new Set(servicios.map((s)=>s.idServicio)).size!==servicios.length)throw new Error('Servicios ausentes o duplicados.');
      for(const m of matrimonios){const relaciones=resultado.relaciones.filter((r)=>r.idMatrimonio===m.idMatrimonio);console.log(`${m.faseCodigo}: ${relaciones.length} asociados, ${relaciones.filter((r)=>r.favorito).length} favoritos, ${relaciones.filter((r)=>r.estado==='SELECCIONADO').length} contratados, ${relaciones.filter((r)=>r.idReserva).length} reservas, ${relaciones.filter((r)=>r.idEvaluacion).length} evaluaciones`);}
      if(resultado.relaciones.some((r)=>!matrimonios.find((m)=>m.idMatrimonio===r.idMatrimonio)?.alcance.includes(r.servicios[0].codigoCategoria)))throw new Error('Proveedor asociado fuera del alcance.');
      if(resultado.relaciones.some((r)=>r.estado==='SELECCIONADO'&&(r.costos.length!==r.servicios.length||!r.idPresupuesto)))throw new Error('Falta sincronización presupuestaria de la contratación.');
      if(resultado.relaciones.some((r)=>r.estado!=='SELECCIONADO'&&r.costos.length))throw new Error('Se generaron costos de proveedores no contratados.');
      const favoritos=await cliente.query(`SELECT mp.id_matrimonio,s.id_categoria_servicio,count(*)::int AS cantidad FROM public.pv_matrimonio_proveedor mp JOIN public.pv_proveedor_servicio s ON s.id_proveedor=mp.id_proveedor AND s.activo JOIN public.gp_matrimonio m ON m.id_matrimonio=mp.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND mp.favorito AND mp.activo GROUP BY mp.id_matrimonio,s.id_categoria_servicio HAVING count(*)>3`,[proyectos]);
      if(favoritos.rows.length)throw new Error('Se excede el límite de favoritos.');
      const reservasInvalidas=await cliente.query(`SELECT count(*)::int AS total FROM public.pv_reserva_proveedor r JOIN public.pv_matrimonio_proveedor mp ON mp.id_matrimonio_proveedor=r.id_matrimonio_proveedor JOIN public.gp_matrimonio m ON m.id_matrimonio=mp.id_matrimonio JOIN public.pv_proveedor_servicio s ON s.id_proveedor_servicio=r.id_proveedor_servicio WHERE m.id_proyecto=ANY($1::uuid[]) AND (s.id_proveedor<>mp.id_proveedor OR NOT EXISTS (SELECT 1 FROM public.pv_disponibilidad_proveedor d WHERE d.id_proveedor=mp.id_proveedor AND d.id_proveedor_servicio=s.id_proveedor_servicio AND d.fecha=r.fecha AND d.disponible AND d.activo))`,[proyectos]);
      if(reservasInvalidas.rows[0].total)throw new Error('Hay reservas sin disponibilidad o con servicio ajeno.');
      const dobles=await cliente.query(`SELECT mp.id_proveedor,r.fecha,count(*) FROM public.pv_reserva_proveedor r JOIN public.pv_matrimonio_proveedor mp ON mp.id_matrimonio_proveedor=r.id_matrimonio_proveedor JOIN public.gp_matrimonio m ON m.id_matrimonio=mp.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND r.activo AND r.estado='CONFIRMADA' GROUP BY mp.id_proveedor,r.fecha HAVING count(*)>1`,[proyectos]);
      if(dobles.rows.length)throw new Error('Hay proveedores con reservas confirmadas simultáneas.');
      const evaluacionesInvalidas=await cliente.query(`SELECT count(*)::int AS total FROM public.pv_evaluacion_proveedor e JOIN public.pv_matrimonio_proveedor mp ON mp.id_matrimonio_proveedor=e.id_matrimonio_proveedor JOIN public.gp_matrimonio m ON m.id_matrimonio=mp.id_matrimonio JOIN public.gp_proyecto p ON p."idProyecto"=m.id_proyecto JOIN public.gp_fase_proyecto f ON f.id_fase_proyecto=p.id_fase_proyecto WHERE p."idProyecto"=ANY($1::uuid[]) AND (f.codigo<>'CIERRE' OR mp.estado_seleccion<>'SELECCIONADO')`,[proyectos]);
      if(evaluacionesInvalidas.rows[0].total)throw new Error('Hay evaluaciones de servicios que aún no han concluido.');
      const costosInvalidos=await cliente.query(`SELECT count(*)::int AS total FROM public.pr_costo_proveedor c JOIN public.pv_matrimonio_proveedor mp ON mp.id_matrimonio_proveedor=c.id_matrimonio_proveedor JOIN public.pv_proveedor_servicio s ON s.id_proveedor_servicio=c.id_proveedor_servicio JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=mp.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND (s.id_proveedor<>mp.id_proveedor OR p.id_matrimonio<>mp.id_matrimonio)`,[proyectos]);
      if(costosInvalidos.rows[0].total)throw new Error('Hay costos de contratación con relaciones inválidas.');
      const duplicados=await cliente.query(`SELECT c.id_matrimonio_proveedor,c.id_proveedor_servicio,count(*) FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND c.activo GROUP BY c.id_matrimonio_proveedor,c.id_proveedor_servicio HAVING count(*)>1`,[proyectos]);
      if(duplicados.rows.length)throw new Error('Hay costos duplicados para la misma relación y servicio.');
      console.log(`Directorio: ${resultado.proveedores.length} proveedores, ${servicios.length} servicios, ${resultado.relaciones.reduce((n,r)=>n+r.costos.length,0)} costos sincronizados.`);
    } finally {await cliente.query('ROLLBACK');}
    const despues=await cliente.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[])',[proyectos,proveedores]);
    if(despues.rows.length)throw new Error('La prueba dejó proyectos o proveedores persistidos.');
    console.log('Rollback comprobado: no permanecen proyectos ni proveedores demo.');
  } finally {await cliente.end();}
}
void main().catch((error)=>{console.error(error instanceof Error?error.message:error);process.exitCode=1;});
