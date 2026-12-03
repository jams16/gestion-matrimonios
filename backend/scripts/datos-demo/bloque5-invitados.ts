import { createHash } from 'node:crypto';
import { ClienteDemo } from './conexion';
import { hoyLima, idDemo, matrimoniosDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';
import { ProveedoresDemoContexto } from './bloque3-proveedores';
import { PresupuestoDemoContexto } from './bloque4-presupuesto';

type Estado = 'PENDIENTE' | 'CONFIRMADO' | 'NO_ASISTE';
type Lado = 'NOVIA' | 'NOVIO' | 'AMBOS';
export interface InvitadoDemo {
  id:string; idPersona:number; nombre:string; idTitular:string|null; pases:number;
  idCategoria:number|null; lado:Lado; idRsvp:string; estado:Estado;
  primera:boolean; segunda:boolean; historial:string[]; requerimientos:string[]; observaciones:string|null; idMesa:string|null;
}
export interface MesaDemo { id:string; nombre:string; capacidad:number; invitados:string[]; asignaciones:string[] }
export interface InvitadosDemoContexto {
  idProyecto:string; idMatrimonio:string; fase:string; invitados:InvitadoDemo[]; mesas:MesaDemo[];
  categorias:Array<{id:number;codigo:string;nombre:string}>; actividadesRelacionadas:string[];
  proveedoresRelacionados:string[]; idPresupuesto:string|null; pendientesAsignacion:string[];
  indicadores:{estimados:number; titulares:number; adicionales:number; total:number; pasesTitulares:number; pasesUtilizados:number; pasesResumenBackend:number; primera:number; segunda:number; confirmados:number; pendientes:number; noAsisten:number; asistentesBackend:number; capacidad:number; asignados:number};
  escenarios:{pendientesConfirmacion:string[]; pendientesMesa:string[]; restricciones:string[]};
}

const nombres=['Ana','Luis','María','Carlos','Lucía','Jorge','Sofía','Miguel','Andrea','Diego','Paola','Daniel','Valeria','José','Claudia','Fernando','Rosa','Javier','Elena','Ricardo','Patricia','Marco','Isabel','Pablo','Carmen','Álvaro','Gabriela','Roberto','Teresa','Hugo','Adriana','Andrés','Natalia','Manuel','Silvia','Alejandro','Daniela','Eduardo','Mariana','Gonzalo','Beatriz','Alonso','Verónica','Raúl','Julieta','Renato','Jimena','César','Mariela','Víctor'];
const apellidos=['Salazar','Rivas','Paredes','Valdivia','Cárdenas','Torres','Núñez','Mendoza','Flores','Cabrera','Guerrero','Vega','García','Castillo','Rojas','Sánchez','Vargas','Chávez','Romero','Pérez','Delgado','Silva','Ortega','Medina','Campos','Herrera','Reyes','Guzmán','Espinoza','Navarro','Aguilar','Ponce','León','Carrasco','Miranda','Fuentes','Palacios','Soto','Valle','Díaz'];
const mesasBase=['Familia de la novia','Familia del novio','Amigos de la universidad','Amistades de la pareja','Compañeros de trabajo','Familia cercana','Amigos de toda la vida','Primos y familiares','Amigos del colegio','Familia y amistades','Compañeros y amigos','Invitados especiales','Familia materna','Familia paterna','Amigos de la pareja','Amistades cercanas','Familia extendida','Mesa del jardín','Mesa de los olivos','Mesa de los jazmines','Mesa de las azucenas','Mesa de las magnolias','Mesa del salón','Mesa de bienvenida','Mesa de reserva'];
const cantidadPorFase:Record<string,number>={BORRADOR:0,INICIO:28,PLANIFICACION:90,MONITOREO_Y_CONTROL:135,EJECUCION:175,CIERRE:105};

export function estadoPara(fase:string, indice:number):Estado {
  if(fase==='INICIO') return 'PENDIENTE';
  const confirmado:Record<string,number>={PLANIFICACION:42,MONITOREO_Y_CONTROL:70,EJECUCION:88,CIERRE:90};
  const valor=(indice*37+11)%100;
  return valor<(confirmado[fase]??0)?'CONFIRMADO':valor>=96?'NO_ASISTE':'PENDIENTE';
}
function fecha(base:string,dias:number):string { const d=new Date(`${base}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+dias); return d.toISOString(); }
function dniDemo(wp:number, matrimonio:string, indice:number):string {
  const n=createHash('sha256').update(`demo-invitado:${wp}:${matrimonio}:${indice}`).digest().readUInt32BE(0);
  return String(10000000+n%90000000);
}

/** Genera exclusivamente registros demo usando la transacción abierta por el llamador. */
export async function crearInvitadosDemo(cliente:ClienteDemo, matrimonios:MatrimonioDemoContexto[], cronogramas:CronogramaDemoContexto[], proveedores:ProveedoresDemoContexto, presupuestos:PresupuestoDemoContexto[], instante=new Date()):Promise<InvitadosDemoContexto[]> {
  if(matrimonios.length!==6 || new Set(matrimonios.map(m=>m.idMatrimonio)).size!==6) throw new Error('Se requieren seis matrimonios demo distintos.');
  const categorias=(await cliente.query('SELECT id_categoria_relacion,codigo,nombre FROM public.iv_categoria_relacion WHERE activo=true ORDER BY orden,id_categoria_relacion')).rows.map(r=>({id:Number(r.id_categoria_relacion),codigo:String(r.codigo),nombre:String(r.nombre)}));
  const requerimientos=(await cliente.query('SELECT id_requerimiento_alimentario,nombre FROM public.iv_requerimiento_alimentario WHERE activo=true ORDER BY id_requerimiento_alimentario')).rows;
  const salida:InvitadosDemoContexto[]=[];
  for(const m of matrimonios) {
    const idx=matrimoniosDemo.findIndex(x=>x.fase===m.faseCodigo);
    if(idx<0 || m.idMatrimonio!==idDemo(m.idWeddingPlanner,'matrimonio',idx) || m.idProyecto!==idDemo(m.idWeddingPlanner,'proyecto',idx)) throw new Error('Contexto de matrimonio ajeno al conjunto demo.');
    const cronograma=cronogramas.find(c=>c.idProyecto===m.idProyecto && c.idMatrimonio===m.idMatrimonio);
    const presupuesto=presupuestos.find(p=>p.idProyecto===m.idProyecto && p.idMatrimonio===m.idMatrimonio);
    if(!cronograma||!presupuesto) throw new Error('Falta contexto del cronograma o presupuesto.');
    const propiedad=await cliente.query('SELECT 1 FROM public.gp_matrimonio m JOIN public.gp_proyecto p ON p."idProyecto"=m.id_proyecto WHERE m.id_matrimonio=$1 AND p."idProyecto"=$2 AND p.id_pm=$3',[m.idMatrimonio,m.idProyecto,m.idWeddingPlanner]);
    if(!propiedad.rows.length) throw new Error('No se pudo validar el matrimonio demo.');
    const existentes=await cliente.query('SELECT 1 FROM public.iv_invitado WHERE id_matrimonio=$1 UNION ALL SELECT 1 FROM public.iv_mesa WHERE id_matrimonio=$1 LIMIT 1',[m.idMatrimonio]);
    if(existentes.rows.length) throw new Error('El matrimonio ya tiene invitados o mesas; no se modificarán.');
    const actividades=cronograma.actividades.filter(a=>a.area==='invitados'||/catering/i.test(a.nombre)).map(a=>a.id);
    const ctx:InvitadosDemoContexto={idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,fase:m.faseCodigo,invitados:[],mesas:[],categorias,actividadesRelacionadas:actividades,proveedoresRelacionados:proveedores.relaciones.filter(r=>r.idMatrimonio===m.idMatrimonio&&r.estado==='SELECCIONADO'&&r.servicios.some(s=>['LOCAL','CATERING','MOBILIARIO'].includes(s.codigoCategoria))).map(r=>r.idMatrimonioProveedor),idPresupuesto:presupuesto.idPresupuesto,pendientesAsignacion:[],indicadores:{estimados:m.cantidadInvitados??0,titulares:0,adicionales:0,total:0,pasesTitulares:0,pasesUtilizados:0,pasesResumenBackend:0,primera:0,segunda:0,confirmados:0,pendientes:0,noAsisten:0,asistentesBackend:0,capacidad:0,asignados:0},escenarios:{pendientesConfirmacion:[],pendientesMesa:[],restricciones:[]}};
    salida.push(ctx);
    const total=Math.min(cantidadPorFase[m.faseCodigo]??0,m.cantidadInvitados??0);
    let titular:InvitadoDemo|null=null; let cupos=0; let grupo=-1;
    const hoy=hoyLima(instante);
    for(let j=0;j<total;j++) {
      const adicional=cupos>0;
      if(!adicional) { grupo++; cupos=(grupo%5===0?2:grupo%3===0?1:0); }
      const pases=adicional?1:cupos+1+(grupo%7===0?1:0);
      const nombre=nombres[(j*13+idx*7)%nombres.length];
      const paterno=apellidos[((adicional?grupo:grupo)+idx*5)%apellidos.length];
      const materno=apellidos[(grupo*7+idx*3+11)%apellidos.length];
      const correo=`demo.wp${m.idWeddingPlanner}.${idx}.${j}@example.com`;
      const dni=dniDemo(m.idWeddingPlanner,m.idMatrimonio,j);
      const persona=await cliente.query('INSERT INTO public.in_persona_natural (nombres,apellido_paterno,apellido_materno,correo_electronico,dni,telefono,codigo_ubigeo,es_activo,fecha_modificacion) VALUES ($1,$2,$3,$4,$5,$6,$7,true,now()) RETURNING id_persona_natural',[nombre,paterno,materno,correo,dni,`900${String(idx*1000+j).padStart(6,'0')}`,m.idUbigeo]);
      const id=idDemo(m.idWeddingPlanner,`b5-invitado-${m.idMatrimonio}`,j); const idPersona=Number(persona.rows[0].id_persona_natural);
      const categoria=categorias.length?categorias[grupo%categorias.length].id:null;
      const lado:Lado=adicional&&titular?titular.lado:(['NOVIA','NOVIO','AMBOS'] as Lado[])[grupo%3];
      const observacion=j%13===0?'Preferencia vegetariana; coordinar menú con catering.':j%17===0?'Solicita ubicación accesible cerca de la entrada.':j%11===0?'Coordinar su ubicación con familiares cercanos.':null;
      await cliente.query('INSERT INTO public.iv_invitado (id_invitado,id_matrimonio,id_persona_natural,id_categoria_relacion,lado_relacion,es_titular,id_invitado_titular,cantidad_pases,observaciones,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,now())',[id,m.idMatrimonio,idPersona,categoria,lado,!adicional,adicional?titular!.id:null,pases,observacion]);
      const estado=estadoPara(m.faseCodigo,j); const primera=estado==='CONFIRMADO';
      const segunda=primera&&['MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].includes(m.faseCodigo)&&(j*17%100<(m.faseCodigo==='MONITOREO_Y_CONTROL'?45:90));
      const idRsvp=idDemo(m.idWeddingPlanner,`b5-rsvp-${m.idMatrimonio}`,j);const f1=fecha(hoy,m.faseCodigo==='CIERRE'?-45:-12);const f2=fecha(hoy,m.faseCodigo==='CIERRE'?-35:-3);
      await cliente.query('INSERT INTO public.iv_rsvp (id_rsvp,id_invitado,estado_rsvp,fecha_respuesta,confirmacion_digital,verificacion_manual_1,fecha_verificacion_manual_1,id_usuario_verificacion_manual_1,verificacion_manual_2,fecha_verificacion_manual_2,id_usuario_verificacion_manual_2,cantidad_asistentes_confirmados,updated_at) VALUES ($1,$2,$3,$4,false,$5,$6,$7,$8,$9,$10,$11,now())',[idRsvp,id,estado,estado==='PENDIENTE'?null:f1,primera,primera?f1:null,primera?m.idWeddingPlanner:null,segunda,segunda?f2:null,segunda?m.idWeddingPlanner:null,estado==='CONFIRMADO'?1:estado==='NO_ASISTE'?0:null]);
      const inv:InvitadoDemo={id,idPersona,nombre:`${nombre} ${paterno} ${materno}`,idTitular:adicional?titular!.id:null,pases,idCategoria:categoria,lado,idRsvp,estado,primera,segunda,historial:[],requerimientos:[],observaciones:observacion,idMesa:null};ctx.invitados.push(inv);
      if(!adicional) titular=inv; else cupos--;
      const eventos:Array<{anterior:Estado|null;nuevo:Estado;observacion:string;fecha:string}>=[];
      if(estado==='NO_ASISTE'&&j%2===0) eventos.push({anterior:'PENDIENTE',nuevo:'CONFIRMADO',observacion:'Primera respuesta afirmativa, posteriormente modificada.',fecha:fecha(hoy,m.faseCodigo==='CIERRE'?-50:-18)});
      if(estado!=='PENDIENTE') eventos.push({anterior:estado==='NO_ASISTE'&&j%2===0?'CONFIRMADO':'PENDIENTE',nuevo:estado,observacion:'Respuesta registrada manualmente.',fecha:f1});
      if(primera) eventos.push({anterior:null,nuevo:estado,observacion:'Verificación manual 1',fecha:f1});
      if(segunda) eventos.push({anterior:null,nuevo:estado,observacion:'Verificación manual 2',fecha:f2});
      for(let k=0;k<eventos.length;k++) {const e=eventos[k],h=idDemo(m.idWeddingPlanner,`b5-historial-${id}`,k); await cliente.query("INSERT INTO public.iv_rsvp_historial (id_rsvp_historial,id_rsvp,estado_anterior,estado_nuevo,canal,fecha_cambio,id_usuario,observacion) VALUES ($1,$2,$3,$4,'MANUAL',$5,$6,$7)",[h,idRsvp,e.anterior,e.nuevo,e.fecha,m.idWeddingPlanner,e.observacion]);inv.historial.push(h);}
      if(j%13===0&&requerimientos.length) {const req=requerimientos[(Math.floor(j/13)+idx)%requerimientos.length],rid=idDemo(m.idWeddingPlanner,`b5-requerimiento-${m.idMatrimonio}`,j);await cliente.query('INSERT INTO public.iv_invitado_requerimiento_alimentario (id_invitado_requerimiento_alimentario,id_invitado,id_requerimiento_alimentario,detalle,activo,updated_at) VALUES ($1,$2,$3,$4,true,now())',[rid,id,req.id_requerimiento_alimentario,'Coordinar opción de menú con catering.']);inv.requerimientos.push(rid);}
    }
    if(['MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].includes(m.faseCodigo)) {
      const numero=Math.min(25,Math.max(8,Math.ceil(total/10)+1));
      for(let k=0;k<numero;k++) {const id=idDemo(m.idWeddingPlanner,`b5-mesa-${m.idMatrimonio}`,k),capacidad=k%4===0?8:k%4===1?12:10,nombre=mesasBase[k];await cliente.query('INSERT INTO public.iv_mesa (id_mesa,id_matrimonio,nombre,numero,capacidad,ubicacion,observaciones,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,true,now())',[id,m.idMatrimonio,nombre,k+1,capacidad,k%2===0?'Salón principal':'Área de recepción',k===numero-1?'Mesa disponible para ajustes.':null]);ctx.mesas.push({id,nombre,capacidad,invitados:[],asignaciones:[]});}
      const titulares=ctx.invitados.filter(x=>!x.idTitular);
      for(let k=0;k<titulares.length;k++) {const t=titulares[k]; const grupo=[t,...ctx.invitados.filter(x=>x.idTitular===t.id)].filter(x=>x.estado==='CONFIRMADO'); if(!grupo.length|| (m.faseCodigo==='MONITOREO_Y_CONTROL'&&k%5===0)|| (m.faseCodigo!=='CIERRE'&&k%13===0))continue;const mesa=ctx.mesas.slice(0,-1).find(x=>x.capacidad-x.invitados.length>=grupo.length);if(!mesa)continue;for(const inv of grupo){const aid=idDemo(m.idWeddingPlanner,`b5-asignacion-${mesa.id}`,inv.id);await cliente.query('INSERT INTO public.iv_mesa_invitado (id_mesa_invitado,id_mesa,id_invitado,numero_asiento,activo,updated_at) VALUES ($1,$2,$3,$4,true,now())',[aid,mesa.id,inv.id,mesa.invitados.length+1]);mesa.invitados.push(inv.id);mesa.asignaciones.push(aid);inv.idMesa=mesa.id;}}
    }
    const inv=ctx.invitados, titulares=inv.filter(x=>!x.idTitular), confirmados=inv.filter(x=>x.estado==='CONFIRMADO');
    ctx.pendientesAsignacion=confirmados.filter(x=>!x.idMesa).map(x=>x.id);
    ctx.indicadores={estimados:m.cantidadInvitados??0,titulares:titulares.length,adicionales:inv.length-titulares.length,total:inv.length,pasesTitulares:titulares.reduce((s,x)=>s+x.pases,0),pasesUtilizados:inv.length,pasesResumenBackend:inv.reduce((s,x)=>s+x.pases,0),primera:inv.filter(x=>x.primera).length,segunda:inv.filter(x=>x.segunda).length,confirmados:confirmados.length,pendientes:inv.filter(x=>x.estado==='PENDIENTE').length,noAsisten:inv.filter(x=>x.estado==='NO_ASISTE').length,asistentesBackend:confirmados.length,capacidad:ctx.mesas.reduce((s,x)=>s+x.capacidad,0),asignados:inv.filter(x=>x.idMesa).length};
    ctx.escenarios={pendientesConfirmacion:inv.filter(x=>x.estado==='PENDIENTE').map(x=>x.id),pendientesMesa:ctx.pendientesAsignacion,restricciones:inv.filter(x=>x.requerimientos.length>0||x.observaciones?.includes('vegetariana')).map(x=>x.id)};
    // No cerrar la segunda ronda mientras todavía quedan verificaciones pendientes.
    if(['MONITOREO_Y_CONTROL','EJECUCION'].includes(m.faseCodigo)&&inv.some(x=>x.primera&&!x.segunda)) {
      const actividad=cronograma.actividades.find(a=>a.nombre==='Realizar segunda confirmación de asistencia');
      if(actividad&&actividad.estado==='COMPLETADA') {
        await cliente.query("UPDATE public.cr_actividad SET estado='EN_PROCESO',updated_at=now() WHERE id_actividad=$1 AND id_proyecto=$2",[actividad.id,m.idProyecto]);
        await cliente.query('UPDATE public.cr_actividad_checklist SET completado=false,fecha_completado=NULL,id_usuario_completo=NULL,updated_at=now() WHERE id_actividad=$1 AND orden=(SELECT max(orden) FROM public.cr_actividad_checklist WHERE id_actividad=$1 AND activo=true)',[actividad.id]);
        await cliente.query("UPDATE public.cr_hito SET estado='PENDIENTE',updated_at=now() WHERE id_proyecto=$1 AND id_hito IN (SELECT id_hito FROM public.cr_hito_actividad WHERE id_actividad=$2)",[m.idProyecto,actividad.id]);
        actividad.estado='EN_PROCESO';
      }
    }
  }
  return salida;
}
