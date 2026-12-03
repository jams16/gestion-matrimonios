import { strict as assert } from 'node:assert';
import { conectar } from './conexion';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { crearCronogramasDemo } from './bloque2-cronograma-timing';
import { crearProveedoresDemo, directorioBase } from './bloque3-proveedores';
import { crearPresupuestosDemo } from './bloque4-presupuesto';
import { crearInvitadosDemo } from './bloque5-invitados';

async function main() {
  const config=leerConfiguracion(process.argv.slice(2));
  if(config.base!=='gestion_matrimonios_test') throw new Error('Solo se permite gestion_matrimonios_test.');
  const db=await conectar(config);
  const proyectos=matrimoniosDemo.map((_,i)=>idDemo(config.idWp,'proyecto',i));
  const proveedoresIds=directorioBase.flatMap(c=>c.nombres.map((_,i)=>idDemo(config.idWp,`b3-proveedor-${c.codigo}`,i)));
  const personas:number[]=[];const invitados:string[]=[];const mesas:string[]=[];
  try {
    const base=await db.query('SELECT current_database() AS base');assert.equal(base.rows[0].base,'gestion_matrimonios_test');
    const previos=await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[])',[proyectos,proveedoresIds]);
    if(previos.rows.length)throw new Error('Hay datos demo previos; prueba cancelada.');
    await db.query('BEGIN');
    try {
      const matrimonios=await crearProyectosYEdt(db,config.idWp);const cronogramas=await crearCronogramasDemo(db,matrimonios);const proveedores=await crearProveedoresDemo(db,matrimonios,cronogramas);const finanzas=await crearPresupuestosDemo(db,matrimonios,cronogramas,proveedores);const contextos=await crearInvitadosDemo(db,matrimonios,cronogramas,proveedores,finanzas);
      for(const c of contextos){
        personas.push(...c.invitados.map(x=>x.idPersona));invitados.push(...c.invitados.map(x=>x.id));mesas.push(...c.mesas.map(x=>x.id));
        const i=c.indicadores;
        if(c.fase==='MONITOREO_Y_CONTROL') console.log(`Catálogo de relaciones: ${c.categorias.length}; invitados con requerimientos: ${c.escenarios.restricciones.length}. Actividades: ${cronogramas.find(x=>x.idProyecto===c.idProyecto)!.actividades.filter(x=>/confirmación|mesas|catering/i.test(x.nombre)).map(x=>`${x.nombre}=${x.estado}`).join(' | ')}`);
        console.log(`${c.fase}: estimados=${i.estimados} titulares=${i.titulares} adicionales=${i.adicionales} personas=${i.total} pases=${i.pasesTitulares} usados=${i.pasesUtilizados} primera=${i.primera} segunda=${i.segunda} pendientes=${i.pendientes} noAsisten=${i.noAsisten} mesas=${c.mesas.length} capacidad=${i.capacidad} asignados=${i.asignados} pendientesAsignar=${c.pendientesAsignacion.length}`);
        const resultado=await db.query(`SELECT count(*)::int total,COALESCE(sum(i.cantidad_pases),0)::int pases,count(*) FILTER(WHERE r.estado_rsvp='CONFIRMADO')::int confirmados,count(*) FILTER(WHERE r.estado_rsvp='PENDIENTE')::int pendientes,count(*) FILTER(WHERE r.estado_rsvp='NO_ASISTE')::int no_asisten,COALESCE(sum(COALESCE(r.cantidad_asistentes_confirmados,i.cantidad_pases)) FILTER(WHERE r.estado_rsvp='CONFIRMADO'),0)::int asistentes FROM public.iv_invitado i JOIN public.iv_rsvp r ON r.id_invitado=i.id_invitado WHERE i.id_matrimonio=$1 AND i.activo`,[c.idMatrimonio]);const r=resultado.rows[0];
        assert.equal(r.total,i.total);assert.equal(r.pases,i.pasesResumenBackend);assert.equal(r.confirmados,i.confirmados);assert.equal(r.pendientes,i.pendientes);assert.equal(r.no_asisten,i.noAsisten);assert.equal(r.asistentes,i.asistentesBackend);
        assert(c.invitados.every(x=>!x.segunda||x.primera));assert(c.mesas.every(x=>x.invitados.length<=x.capacidad));
        for(const t of c.invitados.filter(x=>!x.idTitular)) assert(c.invitados.filter(x=>x.idTitular===t.id).length+1<=t.pases);
      }
      const errores=await db.query(`SELECT 'titular' tipo FROM public.iv_invitado a LEFT JOIN public.iv_invitado t ON t.id_invitado=a.id_invitado_titular WHERE a.id_matrimonio=ANY($1::uuid[]) AND NOT a.es_titular AND (t.id_invitado IS NULL OR NOT t.es_titular OR t.id_matrimonio<>a.id_matrimonio)
      UNION ALL SELECT 'mesa' FROM public.iv_mesa_invitado a JOIN public.iv_invitado i ON i.id_invitado=a.id_invitado JOIN public.iv_mesa m ON m.id_mesa=a.id_mesa WHERE i.id_matrimonio=ANY($1::uuid[]) AND (m.id_matrimonio<>i.id_matrimonio OR (SELECT estado_rsvp FROM public.iv_rsvp WHERE id_invitado=i.id_invitado)<>'CONFIRMADO')
      UNION ALL SELECT 'duplicada' FROM public.iv_mesa_invitado a JOIN public.iv_invitado i ON i.id_invitado=a.id_invitado WHERE i.id_matrimonio=ANY($1::uuid[]) AND a.activo GROUP BY a.id_invitado HAVING count(*)>1
      UNION ALL SELECT 'historial' FROM public.iv_rsvp r JOIN public.iv_invitado i ON i.id_invitado=r.id_invitado WHERE i.id_matrimonio=ANY($1::uuid[]) AND ((r.verificacion_manual_2 AND NOT r.verificacion_manual_1) OR (r.estado_rsvp<>'PENDIENTE' AND NOT EXISTS (SELECT 1 FROM public.iv_rsvp_historial h WHERE h.id_rsvp=r.id_rsvp AND h.estado_nuevo=r.estado_rsvp)))`,[contextos.map(x=>x.idMatrimonio)]);
      assert.equal(errores.rows.length,0,JSON.stringify(errores.rows));
      assert(contextos.find(c=>c.fase==='MONITOREO_Y_CONTROL')!.pendientesAsignacion.length>0);
    } finally {await db.query('ROLLBACK');}
    const quedan=await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[]) UNION ALL SELECT 1 FROM public.pv_proveedor WHERE id_proveedor=ANY($2::uuid[]) UNION ALL SELECT 1 FROM public.in_persona_natural WHERE id_persona_natural=ANY($3::int[]) UNION ALL SELECT 1 FROM public.iv_invitado WHERE id_invitado=ANY($4::uuid[]) UNION ALL SELECT 1 FROM public.iv_mesa WHERE id_mesa=ANY($5::uuid[])',[proyectos,proveedoresIds,personas,invitados,mesas]);
    assert.equal(quedan.rows.length,0);console.log('Rollback comprobado; no quedaron registros de la prueba.');
  } finally {await db.end();}
}
void main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
