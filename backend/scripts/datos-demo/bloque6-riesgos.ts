import { ClienteDemo } from './conexion';
import { idDemo, matrimoniosDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';
import { ProveedoresDemoContexto } from './bloque3-proveedores';
import { PresupuestoDemoContexto } from './bloque4-presupuesto';
import { InvitadosDemoContexto } from './bloque5-invitados';

export type SeveridadDemo = 'BAJO'|'MEDIO'|'ALTO';
type EstadoRiesgo = 'IDENTIFICADO'|'EN_TRATAMIENTO'|'ACTIVO'|'CERRADO';
type Alternativa = 'PLAN_A'|'PLAN_B'|'PLAN_C';
type EstadoMedida = 'SUGERIDA'|'APLICADA'|'DESCARTADA';
export interface RiesgoDemo {
  id:string; idPlantilla:number|null; codigo:string|null; idCategoria:number; nombre:string; responsable:number;
  probabilidad:number; impacto:number; severidad:SeveridadDemo; valor:number; estado:EstadoRiesgo;
  mitigaciones:Array<{id:string;idPlantilla:number|null;estado:EstadoMedida}>;
  planes:Array<{id:string;alternativa:Alternativa;accion:string}>;
  incidencias:Array<{id:string;fecha:string;atendida:boolean;activacion:string|null;idPlan:string|null;costos:string[]}>;
}
export interface CostoExtraDemo { id:string; idCostoPresupuesto:string; idIncidencia:string; idRiesgo:string; idPago:string|null; monto:number; pagado:number }
export interface RiesgosDemoContexto {
  idProyecto:string; idMatrimonio:string; fase:string; riesgos:RiesgoDemo[];
  actividades:Array<{id:string;idRiesgo:string;checklists:string[];dependencias:string[]}>;
  costos:CostoExtraDemo[]; proveedoresRelacionados:string[]; invitadosPendientes:string[];
  presupuesto:{id:string|null;antes:PresupuestoDemoContexto['resumen'];despues:PresupuestoDemoContexto['resumen'];categoriaContingencia:number|null;sobrecostoAntes:number;sobrecostoDespues:number};
  alertas:{riesgosCriticos:string[]; incidencias:string[]; planesActivados:string[]; sobrepresupuesto:boolean; desbalance:number};
}
type Plantilla={id_plantilla_riesgo:number;id_categoria_riesgo:number;codigo:string;nombre:string;descripcion:string;causa_probable:string;efecto_potencial:string;categoria:string};
const niveles=[0.1,0.3,0.5,0.7,0.9];
export function evaluarRiesgo(probabilidad:number,impacto:number):{valor:number;severidad:SeveridadDemo} {
  if(!Number.isInteger(probabilidad)||!Number.isInteger(impacto)||probabilidad<1||probabilidad>5||impacto<1||impacto>5) throw new Error('Probabilidad e impacto deben estar entre 1 y 5.');
  const valor=niveles[probabilidad-1]*niveles[impacto-1];
  return {valor,severidad:valor>=0.18?'ALTO':valor>=0.05?'MEDIO':'BAJO'};
}
const perfiles:Record<string,{cantidad:number;temas:string[][]}>= {
  INICIO:{cantidad:3,temas:[['presupuesto','costo','financ'],['fecha','planific','cronograma'],['invitado','asisten']]},
  PLANIFICACION:{cantidad:8,temas:[['presupuesto','costo'],['proveedor','contrat'],['local','espacio'],['invitado','asisten'],['cronograma','plazo'],['ceremonia','iglesia'],['transporte','movilidad'],['servicio','comunic']]},
  MONITOREO_Y_CONTROL:{cantidad:11,temas:[['invitado','confirm'],['presupuesto','costo','pago'],['proveedor','contrat'],['mesa','distribuc'],['cronograma','retras'],['catering','aliment'],['transporte','movilidad'],['ceremonia','iglesia'],['clima','lluvia'],['seguridad'],['comunic']]},
  EJECUCION:{cantidad:11,temas:[['clima','lluvia'],['proveedor','retras'],['catering','aliment'],['transporte','movilidad'],['sonido','musica'],['invitado','asisten'],['seguridad'],['electric','ilumin'],['cronograma','timing'],['local','espacio'],['salud','emerg']]},
  CIERRE:{cantidad:9,temas:[['pago','presupuesto','costo'],['proveedor','contrat'],['entreg','foto','video'],['invitado','asisten'],['transporte'],['cronograma'],['aliment'],['seguridad'],['comunic']]},
};
const limpiar=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function seleccionarPlantillas(plantillas:Plantilla[],temas:string[][],cantidad:number):Plantilla[] {
  const disponibles=[...plantillas], resultado:Plantilla[]=[];
  for(const tema of temas) {
    if(resultado.length>=cantidad||!disponibles.length) break;
    const puntuar=(p:Plantilla)=>{const texto=limpiar(`${p.nombre} ${p.descripcion} ${p.categoria} ${p.causa_probable} ${p.efecto_potencial}`);return tema.reduce((n,palabra)=>n+(texto.includes(palabra)?1:0),0);};
    disponibles.sort((a,b)=>puntuar(b)-puntuar(a)||a.codigo.localeCompare(b.codigo));resultado.push(disponibles.shift()!);
  }
  while(resultado.length<cantidad&&disponibles.length) resultado.push(disponibles.shift()!);
  return resultado;
}
const red=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

/** No abre ni confirma transacciones; los contextos anteriores deben ser del mismo conjunto demo. */
export async function crearRiesgosDemo(db:ClienteDemo,matrimonios:MatrimonioDemoContexto[],cronogramas:CronogramaDemoContexto[],proveedores:ProveedoresDemoContexto,presupuestos:PresupuestoDemoContexto[],invitados:InvitadosDemoContexto[],instante=new Date()):Promise<RiesgosDemoContexto[]> {
  if(matrimonios.length!==6||new Set(matrimonios.map(x=>x.idMatrimonio)).size!==6)throw new Error('Se requieren los seis matrimonios demo distintos.');
  const plantillas=(await db.query('SELECT p.*,c.nombre AS categoria FROM public.rg_plantilla_riesgo p JOIN public.rg_categoria_riesgo c ON c.id_categoria_riesgo=p.id_categoria_riesgo WHERE p.activo AND c.activo ORDER BY p.codigo')).rows as Plantilla[];
  const mitigaciones=(await db.query('SELECT * FROM public.rg_plantilla_mitigacion WHERE activo ORDER BY id_plantilla_mitigacion')).rows;
  const planes=(await db.query('SELECT * FROM public.rg_plantilla_plan WHERE activo ORDER BY id_plantilla_plan')).rows;
  if(!plantillas.length)throw new Error('El catálogo de riesgos está vacío; restaura los datos base antes de generar el Bloque 6.');
  const resultado:RiesgosDemoContexto[]=[];
  for(const m of matrimonios) {
    const indice=matrimoniosDemo.findIndex(x=>x.fase===m.faseCodigo);
    if(indice<0||m.idProyecto!==idDemo(m.idWeddingPlanner,'proyecto',indice)||m.idMatrimonio!==idDemo(m.idWeddingPlanner,'matrimonio',indice))throw new Error('Matrimonio ajeno al conjunto demo.');
    const cr=cronogramas.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio), pr=presupuestos.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio), iv=invitados.find(x=>x.idProyecto===m.idProyecto&&x.idMatrimonio===m.idMatrimonio);
    if(!cr||!pr||!iv)throw new Error('Faltan contextos previos del matrimonio.');
    const propiedad=await db.query('SELECT 1 FROM public.gp_matrimonio m JOIN public.gp_proyecto p ON p."idProyecto"=m.id_proyecto WHERE m.id_matrimonio=$1 AND p."idProyecto"=$2 AND p.id_pm=$3',[m.idMatrimonio,m.idProyecto,m.idWeddingPlanner]);
    if(!propiedad.rows.length)throw new Error('Propietario de matrimonio no válido.');
    if((await db.query('SELECT 1 FROM public.rg_riesgo WHERE id_proyecto=$1 LIMIT 1',[m.idProyecto])).rows.length)throw new Error('El proyecto ya tiene riesgos; no se modificarán.');
    const cont=pr.categorias.find(x=>x.codigo==='CONTINGENCIA');
    const antes={...pr.resumen};const sobreAntes=cont?red(Math.max(0,cont.comprometido-cont.asignado)):0;
    const ctx:RiesgosDemoContexto={idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,fase:m.faseCodigo,riesgos:[],actividades:[],costos:[],proveedoresRelacionados:proveedores.relaciones.filter(x=>x.idMatrimonio===m.idMatrimonio&&x.estado==='SELECCIONADO').map(x=>x.idMatrimonioProveedor),invitadosPendientes:iv.escenarios.pendientesConfirmacion,presupuesto:{id:pr.idPresupuesto,antes,despues:{...antes},categoriaContingencia:cont?.id??null,sobrecostoAntes:sobreAntes,sobrecostoDespues:sobreAntes},alertas:{riesgosCriticos:[],incidencias:[],planesActivados:[],sobrepresupuesto:false,desbalance:pr.alertas.desbalance}};
    resultado.push(ctx);
    const perfil=perfiles[m.faseCodigo];if(!perfil)continue;
    const elegidas=seleccionarPlantillas(plantillas,perfil.temas,perfil.cantidad);
    const personalizados=['MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].includes(m.faseCodigo)?[{nombre:m.faseCodigo==='MONITOREO_Y_CONTROL'?'Cambios en las confirmaciones y la distribución de mesas':m.faseCodigo==='EJECUCION'?'Necesidad de menús especiales de última hora':'Demora en la entrega de materiales posteriores',descripcion:m.faseCodigo==='MONITOREO_Y_CONTROL'?`Se registran ${iv.indicadores.pendientes} respuestas pendientes y ${iv.pendientesAsignacion.length} asistentes sin mesa.`:m.faseCodigo==='EJECUCION'?`Coordinar las preferencias alimentarias y los ${iv.indicadores.confirmados} asistentes confirmados.`:'Seguimiento de entregables pendientes después de la celebración.',causa:'Cambios de coordinación entre las personas involucradas.',efecto:'Ajustes operativos y posibles costos adicionales.'}]:[];
    const fuentes=[...elegidas.map(p=>({plantilla:p,nombre:p.nombre,descripcion:p.descripcion,causa:p.causa_probable,efecto:p.efecto_potencial})),...personalizados.map(p=>({plantilla:null,nombre:p.nombre,descripcion:p.descripcion,causa:p.causa,efecto:p.efecto}))];
    for(let j=0;j<fuentes.length;j++) {
      const combinaciones:Array<[number,number]>=[[1,1],[1,2],[2,1],[1,3],[2,2],[1,5],[3,2],[2,3],[3,3],[3,4],[4,4],[5,3]];
      const f=fuentes[j],plantilla=f.plantilla,id=idDemo(m.idWeddingPlanner,`b6-riesgo-${m.idProyecto}`,j),[probabilidad,impacto]=combinaciones[(j+indice*2)%combinaciones.length],evaluacion=evaluarRiesgo(probabilidad,impacto);
      const estado:EstadoRiesgo=m.faseCodigo==='CIERRE'&&j%3!==0?'CERRADO':m.faseCodigo==='EJECUCION'&&j===0?'ACTIVO':j%3===0?'IDENTIFICADO':'EN_TRATAMIENTO';
      const idCategoria=plantilla?.id_categoria_riesgo??elegidas[0].id_categoria_riesgo;
      const contexto=`${f.descripcion} Contexto: ${iv.indicadores.total} invitados registrados, ${iv.indicadores.pendientes} respuestas pendientes y presupuesto de ${m.presupuestoInicial}.`.slice(0,1000);
      await db.query('INSERT INTO public.rg_riesgo (id_riesgo,id_proyecto,id_matrimonio,id_plantilla_riesgo,id_categoria_riesgo,id_usuario_responsable,nombre,descripcion,causa_probable,efecto_potencial,probabilidad,impacto,severidad,estado,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,now())',[id,m.idProyecto,m.idMatrimonio,plantilla?.id_plantilla_riesgo??null,idCategoria,m.idWeddingPlanner,f.nombre,contexto,f.causa,f.efecto,probabilidad,impacto,evaluacion.severidad,estado]);
      const r:RiesgoDemo={id,idPlantilla:plantilla?.id_plantilla_riesgo??null,codigo:plantilla?.codigo??null,idCategoria,nombre:f.nombre,responsable:m.idWeddingPlanner,probabilidad,impacto,...evaluacion,estado,mitigaciones:[],planes:[],incidencias:[]};ctx.riesgos.push(r);
      const fuentesMit=mitigaciones.filter(x=>x.id_plantilla_riesgo===plantilla?.id_plantilla_riesgo&&(!x.severidadMinima||x.severidadMinima===r.severidad));
      const medidas=fuentesMit.length?fuentesMit.map(x=>({id:Number(x.id_plantilla_mitigacion),descripcion:String(x.descripcion)})):[{id:null,descripcion:`Revisar anticipadamente ${f.nombre.toLowerCase()} y coordinar responsables.`}];
      for(let k=0;k<medidas.length;k++) {const medida=medidas[k],mid=idDemo(m.idWeddingPlanner,`b6-mitigacion-${id}`,k);const est:EstadoMedida=m.faseCodigo==='CIERRE'&&j%3!==0?'APLICADA':j%5===1?'APLICADA':j%7===3?'DESCARTADA':'SUGERIDA';await db.query('INSERT INTO public.rg_mitigacion_riesgo (id_mitigacion_riesgo,id_riesgo,id_plantilla_mitigacion,descripcion,estado,activo,updated_at) VALUES ($1,$2,$3,$4,$5,true,now())',[mid,id,medida.id,medida.descripcion,est]);r.mitigaciones.push({id:mid,idPlantilla:medida.id,estado:est});}
      if(m.faseCodigo!=='INICIO') {
        const disponibles=planes.filter(x=>x.id_plantilla_riesgo===plantilla?.id_plantilla_riesgo);const usadas=new Set<string>();
        for(const alt of ['PLAN_A','PLAN_B','PLAN_C'] as Alternativa[]) {const fuente=disponibles.find(x=>x.alternativa===alt);const accion=fuente?String(fuente.accion):alt==='PLAN_A'?`Coordinar una solución directa con responsables ante: ${f.nombre}.`:alt==='PLAN_B'?`Activar apoyo alternativo y reorganizar recursos ante: ${f.nombre}.`:`Ajustar el alcance y comunicar el cambio a los involucrados ante: ${f.nombre}.`;if(usadas.has(alt))continue;usadas.add(alt);const pid=idDemo(m.idWeddingPlanner,`b6-plan-${id}`,alt);await db.query('INSERT INTO public.rg_plan_contingencia (id_plan_contingencia,id_riesgo,alternativa,version,accion,id_usuario_responsable,activo,updated_at) VALUES ($1,$2,$3,1,$4,$5,true,now())',[pid,id,alt,accion.slice(0,1000),m.idWeddingPlanner]);r.planes.push({id:pid,alternativa:alt,accion});}
      }
    }
    if(['MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].includes(m.faseCodigo)) {
      for(let k=0;k<2;k++) {const r=ctx.riesgos[k],id=idDemo(m.idWeddingPlanner,`b6-actividad-${m.idProyecto}`,k),inicio=new Date(instante.getTime()+(m.faseCodigo==='CIERRE'?-40+k:k===0?-3:3)*86400000),nombre=k===0?'Verificar recursos de respaldo del evento':'Revisar alternativas ante cambios de asistencia';const estado=m.faseCodigo==='CIERRE'?'COMPLETADA':k===0?'EN_PROCESO':'PENDIENTE';await db.query("INSERT INTO public.cr_actividad (id_actividad,id_proyecto,nombre,descripcion,fecha_inicio,fecha_fin,estado,id_usuario_responsable,orden,modificado_manualmente,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8,true,true,now())",[id,m.idProyecto,nombre,`Seguimiento preventivo del riesgo: ${r.nombre}.`,inicio,estado,m.idWeddingPlanner,500+k]);const checks:string[]=[];for(let c=0;c<2;c++){const cid=idDemo(m.idWeddingPlanner,`b6-check-${id}`,c),completado=estado==='COMPLETADA'||(estado==='EN_PROCESO'&&c===0);await db.query('INSERT INTO public.cr_actividad_checklist (id_actividad_checklist,id_actividad,descripcion,orden,obligatorio,completado,fecha_completado,id_usuario_completo,activo,updated_at) VALUES ($1,$2,$3,$4,true,$5,$6,$7,true,now())',[cid,id,c===0?'Revisar recursos y responsables':'Confirmar acciones y registrar acuerdos',c+1,completado,completado?(estado==='COMPLETADA'?inicio:instante):null,completado?m.idWeddingPlanner:null]);checks.push(cid);}ctx.actividades.push({id,idRiesgo:r.id,checklists:checks,dependencias:[]});}
    }
    if(['EJECUCION','CIERRE'].includes(m.faseCodigo)) {
      if(!pr.idPresupuesto||!cont)throw new Error('Falta la categoría operativa CONTINGENCIA del presupuesto demo.');
      for(let k=0;k<2;k++) {const r=ctx.riesgos[k],fecha=m.faseCodigo==='CIERRE'?new Date(`${m.fechaMatrimonio}T17:00:00Z`):new Date(Math.max(new Date(`${m.fechaMatrimonio}T05:00:00Z`).getTime(),instante.getTime()-(k+1)*3600000)),iid=idDemo(m.idWeddingPlanner,`b6-incidencia-${r.id}`,k),atendida=m.faseCodigo==='CIERRE'||k===0;await db.query('INSERT INTO public.rg_incidencia (id_incidencia,id_riesgo,descripcion,critica,atendida,fecha_incidencia,updated_at) VALUES ($1,$2,$3,$4,$5,$6,now())',[iid,r.id,`Incidencia registrada para ${r.nombre.toLowerCase()}; el equipo coordinó una respuesta.`,r.severidad==='ALTO',atendida,fecha]);const plan=r.planes[k%r.planes.length],aid=idDemo(m.idWeddingPlanner,`b6-activacion-${iid}`,0);await db.query('INSERT INTO public.rg_activacion_plan (id_activacion_plan,id_plan_contingencia,id_incidencia,id_usuario_registro,fecha_activacion,observacion) VALUES ($1,$2,$3,$4,$5,$6)',[aid,plan.id,iid,m.idWeddingPlanner,fecha,`Acción coordinada: ${plan.accion}`.slice(0,1000)]);const incidencia={id:iid,fecha:fecha.toISOString(),atendida,activacion:aid,idPlan:plan.id,costos:[] as string[]};r.incidencias.push(incidencia);ctx.alertas.incidencias.push(iid);ctx.alertas.planesActivados.push(aid);
        if(k===0){const monto=red(Math.max(1250,cont.asignado-cont.comprometido+150)),costoid=idDemo(m.idWeddingPlanner,`b6-costo-${iid}`,0),presid=idDemo(m.idWeddingPlanner,`b6-presupuesto-costo-${iid}`,0),pagado=m.faseCodigo==='CIERRE'?monto:0,pago=pagado?idDemo(m.idWeddingPlanner,`b6-pago-${iid}`,0):null,concepto=`Contingencia: respuesta ante ${r.nombre}`.slice(0,200);await db.query("INSERT INTO public.pr_costo_proveedor (id_costo,id_presupuesto,id_categoria_presupuesto,concepto,monto_estimado,monto_real,estado,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$5,$6,true,now())",[presid,pr.idPresupuesto,cont.id,concepto,monto,pagado?'PAGADO':'CONTRATADO']);await db.query('INSERT INTO public.rg_costo_riesgo (id_costo_riesgo,id_riesgo,id_incidencia,concepto,monto,id_costo_presupuesto,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,true,now())',[costoid,r.id,iid,concepto,monto,presid]);if(pago)await db.query("INSERT INTO public.pr_pago (id_pago,id_costo,monto,fecha_pago,concepto,tipo,activo,updated_at) VALUES ($1,$2,$3,$4,$5,'PAGO_FINAL',true,now())",[pago,presid,monto,fecha,concepto]);incidencia.costos.push(costoid);ctx.costos.push({id:costoid,idCostoPresupuesto:presid,idIncidencia:iid,idRiesgo:r.id,idPago:pago,monto,pagado});pr.costos.push({id:presid,idCategoria:cont.id,concepto,estimado:monto,real:monto,pagado,idRelacion:null,idServicio:null,reutilizado:false,estado:pagado?'PAGADO':'CONTRATADO'});if(pago)pr.pagos.push({id:pago,idCosto:presid,monto:pagado,tipo:'PAGO_FINAL'});cont.comprometido=red(cont.comprometido+monto);}
      }
    }
    for(const r of ctx.riesgos)if(r.severidad==='ALTO')ctx.alertas.riesgosCriticos.push(r.id);
    const extra=ctx.costos.reduce((n,c)=>n+c.monto,0),pagado=ctx.costos.reduce((n,c)=>n+c.pagado,0);
    pr.resumen={estimado:red(antes.estimado+extra),real:red(antes.real+extra),comprometido:red(antes.comprometido+extra),pagado:red(antes.pagado+pagado),saldo:red(Math.max(0,antes.comprometido+extra-antes.pagado-pagado)),disponible:red(pr.presupuestoVigente-antes.comprometido-extra)};
    pr.alertas.sobrepresupuesto=pr.categorias.filter(c=>c.comprometido>c.asignado).map(c=>({idCategoria:c.id,asignado:c.asignado,comprometido:c.comprometido}));pr.alertas.desbalance=red(Math.max(0,-pr.resumen.disponible));
    ctx.presupuesto.despues={...pr.resumen};ctx.presupuesto.sobrecostoDespues=cont?red(Math.max(0,cont.comprometido-cont.asignado)):0;ctx.alertas.sobrepresupuesto=ctx.presupuesto.sobrecostoDespues>0;ctx.alertas.desbalance=pr.alertas.desbalance;
  }
  return resultado;
}
