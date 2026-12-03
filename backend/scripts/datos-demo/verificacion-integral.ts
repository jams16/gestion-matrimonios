import { ClienteDemo } from './conexion';
import { idDemo, matrimoniosDemo } from './config';
import { verificarRelacionesAdicionales } from './verificacion-adicional';

/** Solo lecturas; devuelve errores de integridad en lugar de corregir datos. */
export async function verificarIntegral(db:ClienteDemo,wp:number):Promise<{errores:string[];resumen:Array<Record<string,unknown>>}> {
 const errores:string[]=[],resumen:Array<Record<string,unknown>>=[];
 const ids=matrimoniosDemo.map((_,i)=>idDemo(wp,'proyecto',i));
 for(let i=0;i<ids.length;i++){
  const r=await db.query(`SELECT p."idProyecto" id_proyecto,p.id_pm,p.nombre,p.presupuesto,p.alcance,f.codigo fase,m.id_matrimonio,m.fecha_matrimonio,m.cantidad_invitados,m.id_tipo_ceremonia,
    (SELECT count(*)::int FROM public.gp_edt_matrimonio_elemento e JOIN public.gp_edt_matrimonio d ON d.id_edt_matrimonio=e.id_edt_matrimonio WHERE d.id_matrimonio=m.id_matrimonio AND e.activo) edt,
    (SELECT count(*)::int FROM public.cr_actividad a WHERE a.id_proyecto=p."idProyecto" AND a.activo) actividades,
    (SELECT count(*)::int FROM public.cr_actividad a WHERE a.id_proyecto=p."idProyecto" AND a.activo AND a.estado='COMPLETADA') completadas,
    (SELECT count(*)::int FROM public.cr_actividad_checklist c JOIN public.cr_actividad a ON a.id_actividad=c.id_actividad WHERE a.id_proyecto=p."idProyecto" AND c.activo) checklist,
    (SELECT count(*)::int FROM public.cr_dependencia d JOIN public.cr_actividad a ON a.id_actividad=d.id_actividad_sucesora WHERE a.id_proyecto=p."idProyecto") dependencias,
    (SELECT count(*)::int FROM public.cr_hito h WHERE h.id_proyecto=p."idProyecto" AND h.activo) hitos,
    (SELECT count(*)::int FROM public.cr_timing t WHERE t.id_proyecto=p."idProyecto" AND t.activo) timing,
    (SELECT count(*)::int FROM public.pv_matrimonio_proveedor pv WHERE pv.id_matrimonio=m.id_matrimonio AND pv.activo) proveedores,
    (SELECT count(*)::int FROM public.pv_matrimonio_proveedor pv WHERE pv.id_matrimonio=m.id_matrimonio AND pv.activo AND pv.estado_seleccion='SELECCIONADO') contratados,
    (SELECT count(*)::int FROM public.iv_invitado iv WHERE iv.id_matrimonio=m.id_matrimonio AND iv.activo) invitados,
    (SELECT count(*)::int FROM public.iv_mesa me WHERE me.id_matrimonio=m.id_matrimonio AND me.activo) mesas,
    (SELECT count(*)::int FROM public.rg_riesgo rg WHERE rg.id_proyecto=p."idProyecto" AND rg.activo) riesgos,
    (SELECT count(*)::int FROM public.nt_notificacion n WHERE n.id_proyecto=p."idProyecto" AND n.activo) notificaciones
   FROM public.gp_proyecto p JOIN public.gp_matrimonio m ON m.id_proyecto=p."idProyecto" JOIN public.gp_fase_proyecto f ON f.id_fase_proyecto=p.id_fase_proyecto WHERE p."idProyecto"=$1`,[ids[i]]);
  if(r.rows.length!==1){errores.push(`Falta o está duplicado el proyecto ${matrimoniosDemo[i].fase}.`);continue;}
  const x=r.rows[0];if(x.id_pm!==wp||x.fase!==matrimoniosDemo[i].fase||x.id_matrimonio!==idDemo(wp,'matrimonio',i))errores.push(`Propiedad, fase o matrimonio incorrectos: ${matrimoniosDemo[i].fase}.`);if(!x.edt)errores.push(`EDT vacía: ${x.fase}.`);
  const detalle=await db.query(`SELECT
   (SELECT monto_total FROM public.pr_presupuesto WHERE id_matrimonio=$2 AND activo LIMIT 1) presupuesto_vigente,
   (SELECT count(*)::int FROM public.pr_categoria_presupuesto c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND c.activo) categorias,
   (SELECT count(*)::int FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND c.activo) costos,
   (SELECT COALESCE(sum(CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END),0) FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND c.activo) comprometido,
   (SELECT COALESCE(sum(pa.monto),0) FROM public.pr_pago pa JOIN public.pr_costo_proveedor c ON c.id_costo=pa.id_costo JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND c.activo AND pa.activo) pagado,
   (SELECT count(*)::int FROM public.pr_compromiso_pago cp JOIN public.pr_costo_proveedor c ON c.id_costo=cp.id_costo JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND cp.activo) compromisos,
   (SELECT count(*)::int FROM public.pr_categoria_presupuesto c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto WHERE p.id_matrimonio=$2 AND c.activo AND c.monto_asignado<(SELECT COALESCE(sum(CASE WHEN co.monto_real>0 THEN co.monto_real ELSE co.monto_estimado END),0) FROM public.pr_costo_proveedor co WHERE co.id_categoria_presupuesto=c.id_categoria_presupuesto AND co.activo)) categorias_excedidas,
   (SELECT count(*)::int FROM public.iv_invitado i WHERE i.id_matrimonio=$2 AND i.activo AND i.es_titular) titulares,
   (SELECT count(*)::int FROM public.iv_invitado i WHERE i.id_matrimonio=$2 AND i.activo AND NOT i.es_titular) acompanantes,
   (SELECT COALESCE(sum(i.cantidad_pases),0)::int FROM public.iv_invitado i WHERE i.id_matrimonio=$2 AND i.activo AND i.es_titular) pases_titulares,
   (SELECT count(*)::int FROM public.iv_rsvp r JOIN public.iv_invitado i ON i.id_invitado=r.id_invitado WHERE i.id_matrimonio=$2 AND i.activo AND r.verificacion_manual_1) primera_confirmacion,
   (SELECT count(*)::int FROM public.iv_rsvp r JOIN public.iv_invitado i ON i.id_invitado=r.id_invitado WHERE i.id_matrimonio=$2 AND i.activo AND r.verificacion_manual_2) segunda_confirmacion,
   (SELECT count(*)::int FROM public.iv_mesa_invitado mi JOIN public.iv_mesa me ON me.id_mesa=mi.id_mesa WHERE me.id_matrimonio=$2 AND mi.activo) asignados,
   (SELECT count(*)::int FROM public.rg_riesgo WHERE id_proyecto=$1 AND activo AND severidad='BAJO') riesgos_bajos,
   (SELECT count(*)::int FROM public.rg_riesgo WHERE id_proyecto=$1 AND activo AND severidad='MEDIO') riesgos_medios,
   (SELECT count(*)::int FROM public.rg_riesgo WHERE id_proyecto=$1 AND activo AND severidad='ALTO') riesgos_altos,
   (SELECT count(*)::int FROM public.rg_incidencia i JOIN public.rg_riesgo r ON r.id_riesgo=i.id_riesgo WHERE r.id_proyecto=$1) incidencias,
   (SELECT count(*)::int FROM public.nt_notificacion n WHERE n.id_proyecto=$1 AND n.activo AND n.leida=false) notificaciones_no_leidas`,[ids[i],x.id_matrimonio]);
  resumen.push({...x,...detalle.rows[0]});
 }
 const ejecucion=resumen.find(x=>x.fase==='EJECUCION');
 if(ejecucion){const origen=new Date(String(ejecucion.fecha_matrimonio));for(const x of resumen){const configuracion=matrimoniosDemo.find(d=>d.fase===x.fase);if(!configuracion)continue;const diferencia=Math.round((new Date(String(x.fecha_matrimonio)).getTime()-origen.getTime())/86400000);if(diferencia!==configuracion.dias)errores.push(`Fecha relativa incorrecta para ${x.fase}.`);}}
 const checks:Array<[string,string]>=[
  ['Acompañantes o pases inválidos',`SELECT 1 FROM public.iv_invitado a LEFT JOIN public.iv_invitado t ON t.id_invitado=a.id_invitado_titular JOIN public.gp_matrimonio m ON m.id_matrimonio=a.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND a.activo AND ((NOT a.es_titular AND (t.id_invitado IS NULL OR NOT t.es_titular OR t.id_matrimonio<>a.id_matrimonio)) OR (a.es_titular AND a.cantidad_pases<(SELECT count(*)+1 FROM public.iv_invitado x WHERE x.id_invitado_titular=a.id_invitado AND x.activo))) LIMIT 1`],
  ['Asignación de mesa inválida',`SELECT 1 FROM public.iv_mesa_invitado a JOIN public.iv_invitado i ON i.id_invitado=a.id_invitado JOIN public.iv_mesa t ON t.id_mesa=a.id_mesa JOIN public.gp_matrimonio m ON m.id_matrimonio=i.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND a.activo AND (i.id_matrimonio<>t.id_matrimonio OR (SELECT count(*) FROM public.iv_mesa_invitado b WHERE b.id_invitado=i.id_invitado AND b.activo)>1 OR (SELECT count(*) FROM public.iv_mesa_invitado b WHERE b.id_mesa=t.id_mesa AND b.activo)>t.capacidad) LIMIT 1`],
  ['Segunda confirmación sin primera',`SELECT 1 FROM public.iv_rsvp r JOIN public.iv_invitado i ON i.id_invitado=r.id_invitado JOIN public.gp_matrimonio m ON m.id_matrimonio=i.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND r.verificacion_manual_2 AND NOT r.verificacion_manual_1 LIMIT 1`],
  ['Pago superior al costo',`SELECT 1 FROM public.pr_costo_proveedor c JOIN public.pr_presupuesto p ON p.id_presupuesto=c.id_presupuesto JOIN public.gp_matrimonio m ON m.id_matrimonio=p.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND (SELECT COALESCE(sum(pa.monto),0) FROM public.pr_pago pa WHERE pa.id_costo=c.id_costo AND pa.activo)>CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END LIMIT 1`],
  ['Severidad incorrecta',`SELECT 1 FROM public.rg_riesgo r WHERE r.id_proyecto=ANY($1::uuid[]) AND r.severidad<>CASE WHEN (ARRAY[0.1,0.3,0.5,0.7,0.9])[r.probabilidad]*(ARRAY[0.1,0.3,0.5,0.7,0.9])[r.impacto]>=0.18 THEN 'ALTO' WHEN (ARRAY[0.1,0.3,0.5,0.7,0.9])[r.probabilidad]*(ARRAY[0.1,0.3,0.5,0.7,0.9])[r.impacto]>=0.05 THEN 'MEDIO' ELSE 'BAJO' END LIMIT 1`],
  ['Plan o incidencia relacionados con riesgos distintos',`SELECT 1 FROM public.rg_activacion_plan a JOIN public.rg_plan_contingencia p ON p.id_plan_contingencia=a.id_plan_contingencia JOIN public.rg_riesgo r ON r.id_riesgo=p.id_riesgo JOIN public.rg_incidencia i ON i.id_incidencia=a.id_incidencia WHERE r.id_proyecto=ANY($1::uuid[]) AND i.id_riesgo<>r.id_riesgo LIMIT 1`],
  ['Costo de incidencia o presupuesto inválido',`SELECT 1 FROM public.rg_costo_riesgo c JOIN public.rg_riesgo r ON r.id_riesgo=c.id_riesgo JOIN public.rg_incidencia i ON i.id_incidencia=c.id_incidencia JOIN public.pr_costo_proveedor p ON p.id_costo=c.id_costo_presupuesto JOIN public.pr_presupuesto pr ON pr.id_presupuesto=p.id_presupuesto WHERE r.id_proyecto=ANY($1::uuid[]) AND (i.id_riesgo<>r.id_riesgo OR pr.id_matrimonio<>r.id_matrimonio OR c.monto<>p.monto_real) LIMIT 1`],
  ['Riesgo de catálogo duplicado',`SELECT 1 FROM public.rg_riesgo WHERE id_proyecto=ANY($1::uuid[]) AND activo AND id_plantilla_riesgo IS NOT NULL GROUP BY id_proyecto,id_plantilla_riesgo HAVING count(*)>1 LIMIT 1`],
  ['Padre EDT de otro matrimonio',`SELECT 1 FROM public.gp_edt_matrimonio_elemento e JOIN public.gp_edt_matrimonio_elemento p ON p.id_edt_matrimonio_elemento=e.id_edt_matrimonio_elemento_padre JOIN public.gp_edt_matrimonio d ON d.id_edt_matrimonio=e.id_edt_matrimonio JOIN public.gp_matrimonio m ON m.id_matrimonio=d.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) AND p.id_edt_matrimonio<>e.id_edt_matrimonio LIMIT 1`],
  ['Notificación asociada a riesgo de otro proyecto',`SELECT 1 FROM public.nt_notificacion n JOIN public.nt_notificacion_riesgo d USING(id_notificacion) JOIN public.rg_riesgo r ON r.id_riesgo=d.id_riesgo WHERE n.id_proyecto=ANY($1::uuid[]) AND n.id_proyecto<>r.id_proyecto LIMIT 1`],
  ['Alerta presupuestaria desactualizada',`SELECT 1 FROM public.nt_notificacion n JOIN public.nt_notificacion_presupuesto d USING(id_notificacion) WHERE n.id_proyecto=ANY($1::uuid[]) AND n.activo AND d.tipo_evento_presupuesto IN ('SOBREPRESUPUESTO_CATEGORIA','DESBALANCE_GENERAL') AND d.monto_actual<>(SELECT COALESCE(sum(CASE WHEN c.monto_real>0 THEN c.monto_real ELSE c.monto_estimado END),0) FROM public.pr_costo_proveedor c WHERE c.id_presupuesto=d.id_presupuesto AND c.activo AND (d.id_categoria_presupuesto IS NULL OR c.id_categoria_presupuesto=d.id_categoria_presupuesto)) LIMIT 1`],
  ['Dependencia de actividades inválida',`SELECT 1 FROM public.cr_dependencia d JOIN public.cr_actividad a ON a.id_actividad=d.id_actividad_predecesora JOIN public.cr_actividad b ON b.id_actividad=d.id_actividad_sucesora WHERE a.id_proyecto=ANY($1::uuid[]) AND (a.id_proyecto<>b.id_proyecto OR a.id_actividad=b.id_actividad) LIMIT 1`],
  ['Ciclo en dependencias',`WITH RECURSIVE rutas AS (SELECT d.id_actividad_predecesora inicio,d.id_actividad_sucesora actual,ARRAY[d.id_actividad_predecesora,d.id_actividad_sucesora] camino,d.id_actividad_predecesora=d.id_actividad_sucesora ciclo FROM public.cr_dependencia d JOIN public.cr_actividad a ON a.id_actividad=d.id_actividad_predecesora WHERE a.id_proyecto=ANY($1::uuid[]) UNION ALL SELECT r.inicio,d.id_actividad_sucesora,r.camino||d.id_actividad_sucesora,d.id_actividad_sucesora=ANY(r.camino) FROM rutas r JOIN public.cr_dependencia d ON d.id_actividad_predecesora=r.actual WHERE NOT r.ciclo) SELECT 1 FROM rutas WHERE ciclo LIMIT 1`],
  ['Ciclo en EDT',`WITH RECURSIVE arbol AS (SELECT e.id_edt_matrimonio_elemento id,e.id_edt_matrimonio_elemento_padre padre,ARRAY[e.id_edt_matrimonio_elemento] camino,false ciclo FROM public.gp_edt_matrimonio_elemento e JOIN public.gp_edt_matrimonio d ON d.id_edt_matrimonio=e.id_edt_matrimonio JOIN public.gp_matrimonio m ON m.id_matrimonio=d.id_matrimonio WHERE m.id_proyecto=ANY($1::uuid[]) UNION ALL SELECT ar.id,p.id_edt_matrimonio_elemento_padre,ar.camino||p.id_edt_matrimonio_elemento,p.id_edt_matrimonio_elemento=ANY(ar.camino) FROM arbol ar JOIN public.gp_edt_matrimonio_elemento p ON p.id_edt_matrimonio_elemento=ar.padre WHERE NOT ar.ciclo) SELECT 1 FROM arbol WHERE ciclo LIMIT 1`],
 ];
 for(const [nombre,sql] of checks)if((await db.query(sql,[ids])).rows.length)errores.push(nombre);
 errores.push(...await verificarRelacionesAdicionales(db,ids));
 return {errores,resumen};
}
