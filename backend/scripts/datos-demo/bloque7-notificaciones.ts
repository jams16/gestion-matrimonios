import { ClienteDemo } from './conexion';
import { idDemo, matrimoniosDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';
import { ProveedoresDemoContexto } from './bloque3-proveedores';
import { PresupuestoDemoContexto } from './bloque4-presupuesto';
import { InvitadosDemoContexto } from './bloque5-invitados';
import { RiesgosDemoContexto } from './bloque6-riesgos';
import { AlertasCronogramaService } from '../../src/modules/notificaciones/application/services/alertas-cronograma.service';

type Dominio='CRONOGRAMA'|'PRESUPUESTO'|'RIESGO';
export interface NotificacionDemo {
  id:string; idProyecto:string; idMatrimonio:string; idUsuario:number; dominio:Dominio; tipoEvento:string;
  entidad:string; condicion:string; fechaGeneracion:string; fechaProgramada:null; leida:boolean; activa:boolean; historica:boolean;
  claveDeduplicacion:string; creada:boolean; referencia:string|null;
}
export interface NotificacionesDemoContexto {
  idProyecto:string; idMatrimonio:string; fase:string; notificaciones:NotificacionDemo[];
  resumen:{total:number;cronograma:number;presupuesto:number;riesgo:number;leidas:number;noLeidas:number;activas:number;historicas:number;programadas:number};
}
type Candidato={dominio:Dominio; tipoEvento:string; entidad:string; condicion:string; titulo:string; mensaje:string; referencia?:Date|null; idActividad?:string; idHito?:string; idPresupuesto?:string; idCategoria?:number|null; montoPlanificado?:number; montoActual?:number; diferencia?:number; idRiesgo?:string; idIncidencia?:string; severidad?:string; atendida?:boolean; historica?:boolean};
const dinero=(valor:number)=>valor.toFixed(2);
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

/** Ejecutar en la transacción compartida; solo inserta registros internos, sin enviar comunicaciones. */
export async function crearNotificacionesDemo(db:ClienteDemo,matrimonios:MatrimonioDemoContexto[],cronogramas:CronogramaDemoContexto[],proveedores:ProveedoresDemoContexto,presupuestos:PresupuestoDemoContexto[],invitados:InvitadosDemoContexto[],riesgos:RiesgosDemoContexto[],instante=new Date()):Promise<NotificacionesDemoContexto[]> {
  if(matrimonios.length!==6||new Set(matrimonios.map(m=>m.idMatrimonio)).size!==6)throw new Error('Se requieren seis matrimonios demo distintos.');
  const salida:NotificacionesDemoContexto[]=[];const clasificador=new AlertasCronogramaService();
  for(const m of matrimonios) {
    const indice=matrimoniosDemo.findIndex(x=>x.fase===m.faseCodigo);
    if(indice<0||m.idProyecto!==idDemo(m.idWeddingPlanner,'proyecto',indice)||m.idMatrimonio!==idDemo(m.idWeddingPlanner,'matrimonio',indice))throw new Error('Matrimonio ajeno al conjunto demo.');
    const cr=cronogramas.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio), pr=presupuestos.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio), iv=invitados.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio), rg=riesgos.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio);
    if(!cr||!pr||!iv||!rg||!Array.isArray(proveedores.relaciones))throw new Error('Faltan contextos previos del matrimonio.');
    const propiedad=await db.query('SELECT 1 FROM public.gp_matrimonio m JOIN public.gp_proyecto p ON p."idProyecto"=m.id_proyecto WHERE m.id_matrimonio=$1 AND p."idProyecto"=$2 AND p.id_pm=$3',[m.idMatrimonio,m.idProyecto,m.idWeddingPlanner]);if(!propiedad.rows.length)throw new Error('No se pudo validar el propietario.');
    const ctx:NotificacionesDemoContexto={idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,fase:m.faseCodigo,notificaciones:[],resumen:{total:0,cronograma:0,presupuesto:0,riesgo:0,leidas:0,noLeidas:0,activas:0,historicas:0,programadas:0}};salida.push(ctx);
    if(m.faseCodigo==='BORRADOR')continue;
    const candidatos:Candidato[]=[];
    // El mismo clasificador y fechas de referencia que utiliza el generador real.
    const actividades=await db.query("SELECT id_actividad,nombre,fecha_fin,estado FROM public.cr_actividad WHERE id_proyecto=$1 AND activo AND estado NOT IN ('COMPLETADA','CANCELADA','NO_APLICA') ORDER BY fecha_fin,id_actividad",[m.idProyecto]);
    for(const a of actividades.rows) {const fecha=new Date(a.fecha_fin),clase=clasificador.clasificar(fecha,instante);if(!clase)continue;const vencida=clase==='VENCIDA';candidatos.push({dominio:'CRONOGRAMA',tipoEvento:vencida?'ACTIVIDAD_VENCIDA':'ACTIVIDAD_PROXIMA_VENCER',entidad:String(a.id_actividad),idActividad:String(a.id_actividad),condicion:vencida?'Actividad vencida y no completada':'Actividad no completada próxima a vencer',titulo:vencida?'Actividad vencida':'Actividad próxima a vencer',mensaje:`La actividad “${String(a.nombre)}” ${vencida?'se encuentra vencida.':'vence en los próximos 3 días.'}`,referencia:fecha});}
    const hitos=await db.query("SELECT id_hito,nombre,fecha_objetivo FROM public.cr_hito WHERE id_proyecto=$1 AND activo AND estado NOT IN ('COMPLETADO','NO_APLICA') AND fecha_objetivo IS NOT NULL ORDER BY fecha_objetivo,id_hito",[m.idProyecto]);
    for(const h of hitos.rows){const fecha=new Date(h.fecha_objetivo),clase=clasificador.clasificar(fecha,instante);if(!clase)continue;const vencida=clase==='VENCIDA';candidatos.push({dominio:'CRONOGRAMA',tipoEvento:vencida?'HITO_VENCIDO':'HITO_PROXIMO',entidad:String(h.id_hito),idHito:String(h.id_hito),condicion:vencida?'Hito pendiente vencido':'Hito pendiente próximo',titulo:vencida?'Hito vencido':'Hito próximo',mensaje:`El hito “${String(h.nombre)}” ${vencida?'se encuentra vencido.':'vence en los próximos 3 días.'}`,referencia:fecha});}
    if(pr.idPresupuesto){
      if(rg.presupuesto.id!==pr.idPresupuesto||rg.presupuesto.despues.comprometido!==pr.resumen.comprometido)throw new Error('El contexto financiero posterior a riesgos no coincide.');
      const finanzas=await db.query(`SELECT c.id_categoria_presupuesto,c.nombre,c.monto_asignado,COALESCE(sum(CASE WHEN co.monto_real>0 THEN co.monto_real ELSE co.monto_estimado END),0) actual FROM public.pr_categoria_presupuesto c LEFT JOIN public.pr_costo_proveedor co ON co.id_categoria_presupuesto=c.id_categoria_presupuesto AND co.id_presupuesto=c.id_presupuesto AND co.activo WHERE c.id_presupuesto=$1 AND c.activo GROUP BY c.id_categoria_presupuesto,c.nombre,c.monto_asignado ORDER BY c.id_categoria_presupuesto`,[pr.idPresupuesto]);
      for(const c of finanzas.rows){const actual=Number(c.actual),plan=Number(c.monto_asignado),diferencia=round(actual-plan);if(diferencia<=0)continue;candidatos.push({dominio:'PRESUPUESTO',tipoEvento:'SOBREPRESUPUESTO_CATEGORIA',entidad:String(c.id_categoria_presupuesto),condicion:'Monto comprometido superior al asignado',idPresupuesto:pr.idPresupuesto,idCategoria:Number(c.id_categoria_presupuesto),montoPlanificado:plan,montoActual:actual,diferencia,titulo:`Sobrepresupuesto en ${c.nombre}`,mensaje:`La categoría ${c.nombre} excede lo asignado en ${dinero(diferencia)} PEN.`});}
      const monto=round(finanzas.rows.reduce((n,c)=>n+Number(c.actual),0));if(monto!==round(pr.resumen.comprometido))throw new Error('El presupuesto real no coincide con los contextos previos.');
      if(monto>pr.presupuestoVigente){const diferencia=round(monto-pr.presupuestoVigente);candidatos.push({dominio:'PRESUPUESTO',tipoEvento:'DESBALANCE_GENERAL',entidad:pr.idPresupuesto,condicion:'Monto comprometido superior al presupuesto vigente',idPresupuesto:pr.idPresupuesto,idCategoria:null,montoPlanificado:pr.presupuestoVigente,montoActual:monto,diferencia,titulo:'Desbalance general del presupuesto',mensaje:`El monto comprometido excede el presupuesto disponible en ${dinero(diferencia)} PEN.`});}
    }
    for(const r of rg.riesgos){
      if(r.severidad==='ALTO')candidatos.push({dominio:'RIESGO',tipoEvento:'RIESGO_CRITICO',entidad:r.id,idRiesgo:r.id,severidad:r.severidad,condicion:'Riesgo evaluado con severidad alta',titulo:`Riesgo crítico: ${r.nombre}`.slice(0,200),mensaje:`Se requiere atención para ${r.nombre}. Severidad: ${r.severidad}.`,historica:m.faseCodigo==='CIERRE'||r.estado==='CERRADO',atendida:r.estado==='CERRADO'});
      for(const inc of r.incidencias){if(new Date(inc.fecha)>instante)throw new Error('La incidencia aún no ha ocurrido.');candidatos.push({dominio:'RIESGO',tipoEvento:'INCIDENCIA_REGISTRADA',entidad:inc.id,idRiesgo:r.id,idIncidencia:inc.id,severidad:r.severidad,condicion:'Incidencia registrada con activación de plan',titulo:'Incidencia de riesgo requiere atención',mensaje:`Se registró una incidencia para ${r.nombre}; ${inc.atendida?'fue atendida':'requiere atención'} y tiene una respuesta activada.`,historica:inc.atendida,atendida:inc.atendida});}
    }
    for(const c of candidatos) {
      const clave=[m.idProyecto,m.idWeddingPlanner,c.dominio,c.tipoEvento,c.entidad,c.referencia?.toISOString()??''].join('|');
      // La búsqueda refleja las claves de equivalencia usadas por cada módulo.
      let existentes:{rows:Array<Record<string,any>>};
      if(c.dominio==='CRONOGRAMA')existentes=await db.query('SELECT n.* FROM public.nt_notificacion n JOIN public.nt_notificacion_cronograma d USING(id_notificacion) WHERE n.activo AND n.id_proyecto=$1 AND n.id_usuario_destino=$2 AND d.tipo_evento_cronograma=$3 AND d.id_actividad IS NOT DISTINCT FROM $4::uuid AND d.id_hito IS NOT DISTINCT FROM $5::uuid AND d.fecha_referencia IS NOT DISTINCT FROM $6::timestamptz',[m.idProyecto,m.idWeddingPlanner,c.tipoEvento,c.idActividad??null,c.idHito??null,c.referencia??null]);
      else if(c.dominio==='PRESUPUESTO')existentes=await db.query('SELECT n.*,d.monto_planificado,d.monto_actual,d.diferencia FROM public.nt_notificacion n JOIN public.nt_notificacion_presupuesto d USING(id_notificacion) WHERE n.activo AND n.id_proyecto=$1 AND n.id_usuario_destino=$2 AND d.id_presupuesto=$3 AND d.tipo_evento_presupuesto=$4 AND d.id_categoria_presupuesto IS NOT DISTINCT FROM $5::int',[m.idProyecto,m.idWeddingPlanner,c.idPresupuesto,c.tipoEvento,c.idCategoria??null]);
      else existentes=await db.query('SELECT n.* FROM public.nt_notificacion n JOIN public.nt_notificacion_riesgo d USING(id_notificacion) WHERE n.activo AND n.id_proyecto=$1 AND n.id_usuario_destino=$2 AND d.tipo_evento_riesgo=$3 AND d.id_riesgo=$4 AND d.id_incidencia IS NOT DISTINCT FROM $5::uuid',[m.idProyecto,m.idWeddingPlanner,c.tipoEvento,c.idRiesgo,c.idIncidencia??null]);
      if(existentes.rows.length>1)throw new Error('Hay notificaciones equivalentes duplicadas en el proyecto demo.');
      const existente=existentes.rows[0];if(existente&&c.dominio==='PRESUPUESTO'&&(Number(existente.monto_actual)!==c.montoActual||Number(existente.monto_planificado)!==c.montoPlanificado||round(Number(existente.diferencia))!==c.diferencia))throw new Error('Existe una alerta financiera con montos desactualizados; no se modificará.');
      if(existente&&(existente.fecha_programada!==null||existente.enviada_push))throw new Error('La notificación equivalente no es exclusivamente interna; no se modificará.');
      const id=existente?String(existente.id_notificacion):idDemo(m.idWeddingPlanner,`b7-notificacion-${m.idProyecto}`,clave),leida=existente?Boolean(existente.leida):m.faseCodigo==='CIERRE'||!!c.historica||ctx.notificaciones.length%5===0;
      if(!existente){await db.query('INSERT INTO public.nt_notificacion (id_notificacion,id_usuario_destino,id_proyecto,tipo,titulo,mensaje,fecha_generacion,fecha_programada,leida,enviada_push,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,false,true,now())',[id,m.idWeddingPlanner,m.idProyecto,c.dominio,c.titulo,c.mensaje,instante,leida]);
        if(c.dominio==='CRONOGRAMA')await db.query('INSERT INTO public.nt_notificacion_cronograma (id_notificacion,id_actividad,id_hito,tipo_evento_cronograma,fecha_referencia) VALUES ($1,$2,$3,$4,$5)',[id,c.idActividad??null,c.idHito??null,c.tipoEvento,c.referencia??null]);
        if(c.dominio==='PRESUPUESTO')await db.query('INSERT INTO public.nt_notificacion_presupuesto (id_notificacion,id_presupuesto,id_categoria_presupuesto,id_costo,tipo_evento_presupuesto,monto_planificado,monto_actual,diferencia) VALUES ($1,$2,$3,NULL,$4,$5,$6,$7)',[id,c.idPresupuesto,c.idCategoria??null,c.tipoEvento,c.montoPlanificado,c.montoActual,c.diferencia]);
        if(c.dominio==='RIESGO')await db.query('INSERT INTO public.nt_notificacion_riesgo (id_notificacion,id_riesgo,id_incidencia,tipo_evento_riesgo,severidad,atendida) VALUES ($1,$2,$3,$4,$5,$6)',[id,c.idRiesgo,c.idIncidencia??null,c.tipoEvento,c.severidad??null,c.atendida??false]);
      }
      const item:NotificacionDemo={id,idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,idUsuario:m.idWeddingPlanner,dominio:c.dominio,tipoEvento:c.tipoEvento,entidad:c.entidad,condicion:c.condicion,fechaGeneracion:existente?new Date(existente.fecha_generacion).toISOString():instante.toISOString(),fechaProgramada:null,leida,activa:true,historica:m.faseCodigo==='CIERRE'||!!c.historica,claveDeduplicacion:clave,creada:!existente,referencia:c.referencia?.toISOString()??null};ctx.notificaciones.push(item);
    }
    const n=ctx.notificaciones;ctx.resumen={total:n.length,cronograma:n.filter(x=>x.dominio==='CRONOGRAMA').length,presupuesto:n.filter(x=>x.dominio==='PRESUPUESTO').length,riesgo:n.filter(x=>x.dominio==='RIESGO').length,leidas:n.filter(x=>x.leida).length,noLeidas:n.filter(x=>!x.leida).length,activas:n.filter(x=>x.activa).length,historicas:n.filter(x=>x.historica).length,programadas:0};
  }
  return salida;
}
