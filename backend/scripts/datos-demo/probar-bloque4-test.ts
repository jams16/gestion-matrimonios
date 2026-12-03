import { conectar } from './conexion';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { crearCronogramasDemo } from './bloque2-cronograma-timing';
import { crearProveedoresDemo, directorioBase } from './bloque3-proveedores';
import { crearPresupuestosDemo } from './bloque4-presupuesto';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';

async function main(){
  const config=leerConfiguracion(process.argv.slice(2));if(config.base!=='gestion_matrimonios_test')throw new Error('Solo se permite gestion_matrimonios_test.');
  const cliente=await conectar(config);const ids=matrimoniosDemo.map((_,i)=>idDemo(config.idWp,'proyecto',i));const proveedoresIds=directorioBase.flatMap((c)=>c.nombres.map((_,i)=>idDemo(config.idWp,`b3-proveedor-${c.codigo}`,i)));
  try{
    const previos=await cliente.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[])',[ids,proveedoresIds]);if(previos.rows.length)throw new Error('Existen registros demo previos; no se modificarán.');
    await cliente.query('BEGIN');
    try{
      const matrimonios=await crearProyectosYEdt(cliente,config.idWp);const cronogramas=await crearCronogramasDemo(cliente,matrimonios);const proveedores=await crearProveedoresDemo(cliente,matrimonios,cronogramas);const finanzas=await crearPresupuestosDemo(cliente,matrimonios,cronogramas,proveedores);
      const reutilizados=proveedores.relaciones.flatMap((r)=>r.costos.map((c)=>c.idCosto));const encontrados=finanzas.flatMap((f)=>f.costos.filter((c)=>c.reutilizado).map((c)=>c.id));if(reutilizados.length!==37||reutilizados.some((id)=>!encontrados.includes(id)))throw new Error('No se reutilizaron los 37 costos.');
      for(const f of finanzas){
        const vencidas=f.compromisos.filter((c)=>c.vencido).length;
        console.log(`${f.fase}: presupuesto ${f.presupuestoVigente}, categorías ${f.categorias.length}, costos ${f.costos.filter((c)=>c.reutilizado).length}+${f.costos.filter((c)=>!c.reutilizado).length}, estimado ${f.resumen.estimado}, real ${f.resumen.real}, comprometido ${f.resumen.comprometido}, pagado ${f.resumen.pagado}, saldo ${f.resumen.saldo}, pagos ${f.pagos.length}, compromisos ${f.compromisos.length}, vencidos ${vencidas}, actividades ${f.actividadesPago.length}, sobrecostos ${f.alertas.sobrepresupuesto.length}, desbalance ${f.alertas.desbalance}`);
        console.log(`  Cuotas registradas como pago: ${f.pagos.filter((p)=>p.tipo==='CUOTA').length}; compromisos pendientes: ${f.compromisos.length}.`);
        if(!f.idPresupuesto)continue;
        const real=await cliente.query(`SELECT COALESCE(sum(monto_estimado),0)::numeric AS estimado,COALESCE(sum(monto_real),0)::numeric AS real,COALESCE(sum(CASE WHEN monto_real>0 THEN monto_real ELSE monto_estimado END),0)::numeric AS comprometido FROM public.pr_costo_proveedor WHERE id_presupuesto=$1 AND activo=true`,[f.idPresupuesto]);
        const pagos=await cliente.query(`SELECT COALESCE(sum(p.monto),0)::numeric AS pagado FROM public.pr_pago p JOIN public.pr_costo_proveedor c ON c.id_costo=p.id_costo WHERE c.id_presupuesto=$1 AND p.activo AND c.activo`,[f.idPresupuesto]);
        if(Number(real.rows[0].estimado)!==f.resumen.estimado||Number(real.rows[0].real)!==f.resumen.real||Number(real.rows[0].comprometido)!==f.resumen.comprometido||Number(pagos.rows[0].pagado)!==f.resumen.pagado)throw new Error(`Resumen financiero inconsistente para ${f.fase}.`);
      }
      const duplicados=await cliente.query(`SELECT c.id_matrimonio_proveedor,c.id_proveedor_servicio FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND c.activo AND c.id_proveedor_servicio IS NOT NULL GROUP BY c.id_matrimonio_proveedor,c.id_proveedor_servicio HAVING count(*)>1`,[ids]);if(duplicados.rows.length)throw new Error('Hay costos de proveedor duplicados.');
      const pagosExcesivos=await cliente.query(`SELECT c.id_costo FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio JOIN public.pr_pago pa ON pa.id_costo=c.id_costo AND pa.activo WHERE m.id_proyecto=ANY($1::uuid[]) GROUP BY c.id_costo HAVING sum(pa.monto)>CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END`,[ids]);if(pagosExcesivos.rows.length)throw new Error('Hay pagos que superan su costo.');
      const compromisosExcesivos=await cliente.query(`SELECT c.id_costo FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND (SELECT COALESCE(sum(cp.monto_programado),0) FROM public.pr_compromiso_pago cp WHERE cp.id_costo=c.id_costo AND cp.activo) > (CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END)-(SELECT COALESCE(sum(pa.monto),0) FROM public.pr_pago pa WHERE pa.id_costo=c.id_costo AND pa.activo)`,[ids]);if(compromisosExcesivos.rows.length)throw new Error('Hay compromisos pendientes superiores al saldo.');
      const marcadosPagados=await cliente.query(`SELECT c.id_costo FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND c.estado='PAGADO' AND (SELECT COALESCE(sum(pa.monto),0) FROM public.pr_pago pa WHERE pa.id_costo=c.id_costo AND pa.activo) < CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END`,[ids]);if(marcadosPagados.rows.length)throw new Error('Hay costos pagados con saldo pendiente.');
      if(!finanzas.some((f)=>f.pagos.some((p)=>p.tipo==='CUOTA')))throw new Error('No se generaron cuotas pagadas.');
      const monitoreo=finanzas.find((f)=>f.fase==='MONITOREO_Y_CONTROL')!;if(monitoreo.alertas.sobrepresupuesto.length<2||!monitoreo.categorias.some((c)=>c.comprometido<=c.asignado))throw new Error('Falta el escenario de sobrepresupuesto por categorías.');
      const ejecucion=finanzas.find((f)=>f.fase==='EJECUCION')!;if(ejecucion.alertas.desbalance<=0)throw new Error('Falta el escenario de desbalance general.');
      const sinActividad=await cliente.query(`SELECT count(*)::int AS total FROM public.pr_compromiso_pago cp JOIN public.pr_costo_proveedor c ON c.id_costo=cp.id_costo JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM public.cr_actividad a WHERE a.id_proyecto=m.id_proyecto AND a.descripcion='Compromiso de pago '||cp.id_compromiso::text||'.')`,[ids]);if(sinActividad.rows[0].total)throw new Error('Hay compromisos sin actividad.');
    }finally{await cliente.query('ROLLBACK');}
    const despues=await cliente.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[])',[ids,proveedoresIds]);if(despues.rows.length)throw new Error('La prueba dejó datos demo persistidos.');console.log('Rollback comprobado.');
  }finally{await cliente.end();}
}
void main().catch((error)=>{console.error(error instanceof Error?error.message:error);process.exitCode=1;});
