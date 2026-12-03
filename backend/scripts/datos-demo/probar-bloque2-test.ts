import { conectar } from './conexion';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { crearCronogramasDemo } from './bloque2-cronograma-timing';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';

async function main() {
  const config=leerConfiguracion(process.argv.slice(2));
  if(config.base!=='gestion_matrimonios_test')throw new Error('Solo se permite gestion_matrimonios_test.');
  const cliente=await conectar(config); const ids=matrimoniosDemo.map((_,i)=>idDemo(config.idWp,'proyecto',i));
  try {
    const previo=await cliente.query('SELECT "idProyecto" FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids]);
    if(previo.rows.length)throw new Error('Ya existen datos de prueba para este usuario.');
    await cliente.query('BEGIN');
    try {
      const matrimonios=await crearProyectosYEdt(cliente,config.idWp);
      const cronogramas=await crearCronogramasDemo(cliente,matrimonios);
      for(let i=0;i<cronogramas.length;i++){const c=cronogramas[i];console.log(`${matrimonios[i].faseCodigo}: ${c.actividades.length} actividades, ${c.checklists.length} checklists, ${c.dependencias.length} dependencias, ${c.hitos.length} hitos, ${c.timing.length} timing`);}
      const invalidos=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_dependencia d JOIN public.cr_actividad p ON p.id_actividad=d.id_actividad_predecesora JOIN public.cr_actividad s ON s.id_actividad=d.id_actividad_sucesora WHERE p.id_proyecto=ANY($1::uuid[]) AND (p.id_proyecto<>s.id_proyecto OR p.id_actividad=s.id_actividad OR p.fecha_fin + make_interval(days=>d.dias_desfase)>s.fecha_inicio)`,[ids]);
      if(invalidos.rows[0].total)throw new Error('Hay dependencias de actividad incompatibles.');
      const estadosInvalidos=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_actividad a WHERE a.id_proyecto=ANY($1::uuid[]) AND a.estado='COMPLETADA' AND (EXISTS (SELECT 1 FROM public.cr_actividad_checklist c WHERE c.id_actividad=a.id_actividad AND c.activo AND c.obligatorio AND NOT c.completado) OR EXISTS (SELECT 1 FROM public.cr_dependencia d JOIN public.cr_actividad pre ON pre.id_actividad=d.id_actividad_predecesora WHERE d.id_actividad_sucesora=a.id_actividad AND pre.estado<>'COMPLETADA'))`,[ids]);
      if(estadosInvalidos.rows[0].total)throw new Error('Hay actividades completadas con requisitos pendientes.');
      const hitosInvalidos=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_hito h WHERE h.id_proyecto=ANY($1::uuid[]) AND h.estado='COMPLETADO' AND EXISTS (SELECT 1 FROM public.cr_hito_actividad ha JOIN public.cr_actividad a ON a.id_actividad=ha.id_actividad WHERE ha.id_hito=h.id_hito AND a.estado<>'COMPLETADA')`,[ids]);
      if(hitosInvalidos.rows[0].total)throw new Error('Hay hitos completados con actividades pendientes.');
      const cruzadas=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_hito_actividad ha JOIN public.cr_hito h ON h.id_hito=ha.id_hito JOIN public.cr_actividad a ON a.id_actividad=ha.id_actividad WHERE h.id_proyecto=ANY($1::uuid[]) AND h.id_proyecto<>a.id_proyecto`,[ids]);
      if(cruzadas.rows[0].total)throw new Error('Hay actividades asociadas a hitos de otro proyecto.');
      const ciclos=await cliente.query(`WITH RECURSIVE recorrido AS (
        SELECT d.id_actividad_predecesora AS origen, d.id_actividad_sucesora AS destino, ARRAY[d.id_actividad_predecesora,d.id_actividad_sucesora] AS camino, d.id_actividad_predecesora=d.id_actividad_sucesora AS ciclo
        FROM public.cr_dependencia d JOIN public.cr_actividad a ON a.id_actividad=d.id_actividad_predecesora WHERE a.id_proyecto=ANY($1::uuid[])
        UNION ALL SELECT r.origen,d.id_actividad_sucesora,r.camino||d.id_actividad_sucesora,d.id_actividad_sucesora=ANY(r.camino)
        FROM recorrido r JOIN public.cr_dependencia d ON d.id_actividad_predecesora=r.destino WHERE NOT r.ciclo
      ) SELECT count(*)::int AS total FROM recorrido WHERE ciclo`,[ids]);
      if(ciclos.rows[0].total)throw new Error('Hay ciclos en las dependencias.');
      const timingInvalido=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_timing_dependencia d JOIN public.cr_timing p ON p.id_timing=d.id_timing_predecesor JOIN public.cr_timing s ON s.id_timing=d.id_timing_sucesor WHERE p.id_proyecto=ANY($1::uuid[]) AND (p.id_proyecto<>s.id_proyecto OR p.id_timing=s.id_timing OR p.fecha_hora_fin+make_interval(mins=>p.tiempo_extra_minutos+d.minutos_desfase)>s.fecha_hora_inicio)`,[ids]);
      if(timingInvalido.rows[0].total)throw new Error('Hay dependencias de timing incompatibles.');
      const tiposInvalidos=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_timing t JOIN public.gp_matrimonio m ON m.id_proyecto=t.id_proyecto WHERE t.id_proyecto=ANY($1::uuid[]) AND t.id_plantilla_timing IS NOT NULL AND EXISTS (SELECT 1 FROM public.cr_plantilla_timing_tipo_ceremonia x WHERE x.id_plantilla_timing=t.id_plantilla_timing) AND NOT EXISTS (SELECT 1 FROM public.cr_plantilla_timing_tipo_ceremonia x WHERE x.id_plantilla_timing=t.id_plantilla_timing AND x.id_tipo_ceremonia=m.id_tipo_ceremonia)`,[ids]);
      if(tiposInvalidos.rows[0].total)throw new Error('Hay momentos incompatibles con la ceremonia.');
      const edtInvalido=await cliente.query(`SELECT count(*)::int AS total FROM public.cr_actividad a JOIN public.gp_matrimonio m ON m.id_proyecto=a.id_proyecto WHERE a.id_proyecto=ANY($1::uuid[]) AND a.id_plantilla_actividad IS NOT NULL AND EXISTS (SELECT 1 FROM public.cr_plantilla_actividad_edt v WHERE v.id_plantilla_actividad=a.id_plantilla_actividad) AND NOT EXISTS (SELECT 1 FROM public.cr_plantilla_actividad_edt v JOIN public.gp_edt_matrimonio_elemento e ON e.id_edt_elemento_origen=v.id_elemento_edt AND e.activo=true JOIN public.gp_edt_matrimonio edt ON edt.id_edt_matrimonio=e.id_edt_matrimonio AND edt.estado=true WHERE v.id_plantilla_actividad=a.id_plantilla_actividad AND edt.id_matrimonio=m.id_matrimonio)`,[ids]);
      if(edtInvalido.rows[0].total)throw new Error('Hay actividades incompatibles con la EDT.');
      if(cronogramas[0].actividades.length || cronogramas[0].timing.length)throw new Error('El borrador tiene cronograma operativo.');
    } finally {await cliente.query('ROLLBACK');}
    const despues=await cliente.query('SELECT "idProyecto" FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids]);
    if(despues.rows.length)throw new Error('La prueba dejó proyectos persistidos.');
    console.log('Rollback comprobado.');
  } finally {await cliente.end();}
}
void main().catch((e)=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
