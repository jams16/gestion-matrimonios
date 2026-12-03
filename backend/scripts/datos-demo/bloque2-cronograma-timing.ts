import { ClienteDemo } from './conexion';
import { idDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDateService, TipoTemporalCronograma } from '../../src/modules/cronograma/application/services/cronograma-date.service';

type Fila = Record<string, any>;
type Actividad = { id: string; plantilla: number | null; nombre: string; fin: Date; inicio: Date; estado: string; area: string; orden: number; edt: string[] };
export interface CronogramaDemoContexto {
  idProyecto: string; idMatrimonio: string;
  actividades: Actividad[];
  hitos: Array<{ id: string; plantilla: number | null; actividades: string[] }>;
  checklists: Array<{ id: string; idActividad: string }>;
  dependencias: Array<{ id: string; predecesora: string; sucesora: string }>;
  timing: Array<{ id: string; plantilla: number | null; inicio: Date; fin: Date }>;
  dependenciasTiming: Array<{ id: number; predecesora: string; sucesora: string }>;
  actividadesPorArea: Record<string, string[]>;
}

const personalizadas: Array<[string,string,string[],number]> = [
  ['Revisar prioridades de la pareja','alcance',['Conversar sobre la experiencia deseada','Registrar prioridades y decisiones'],370],
  ['Validar alcance con las familias','alcance',['Compartir el alcance preliminar','Documentar observaciones de las familias'],360],
  ['Preparar calendario de decisiones','cronograma',['Identificar decisiones con fecha límite','Revisar fechas con la pareja'],350],
  ['Comparar propuestas de locales','proveedores',['Solicitar propuestas detalladas','Comparar aforo y condiciones'],330],
  ['Revisar contrato del local','proveedores',['Confirmar horarios y aforo','Revisar condiciones de cancelación'],310],
  ['Evaluar propuestas de catering','proveedores',['Solicitar menús y cotizaciones','Comparar servicio y equipamiento'],290],
  ['Definir la propuesta floral','proveedores',['Compartir paleta de colores','Confirmar disponibilidad de flores'],275],
  ['Coordinar la producción fotográfica','proveedores',['Identificar fotografías imprescindibles','Confirmar equipo y tiempos'],260],
  ['Revisar condiciones de contratación','proveedores',['Verificar entregables de cada servicio','Registrar plazos de contratación'],245],
  ['Distribuir presupuesto por categoría','presupuesto',['Asignar montos por rubro','Reservar un fondo de contingencia'],230],
  ['Revisar adelantos comprometidos','presupuesto',['Comparar contratos y adelantos','Registrar fechas de pago'],215],
  ['Actualizar proyección de gastos','presupuesto',['Contrastar costos reales y estimados','Revisar el saldo disponible'],200],
  ['Organizar contactos de invitados','invitados',['Revisar nombres y datos de contacto','Identificar invitados por lado'],185],
  ['Preparar invitaciones del evento','invitados',['Validar el diseño con la pareja','Preparar la lista de destinatarios'],170],
  ['Realizar primera confirmación de asistencia','invitados',['Consultar asistencia de los invitados','Registrar respuestas pendientes'],155],
  ['Revisar requerimientos alimentarios','invitados',['Identificar alergias y preferencias','Compartir requerimientos con catering'],140],
  ['Coordinar alojamiento y transporte','logistica',['Confirmar alternativas de alojamiento','Revisar rutas y horarios de traslado'],125],
  ['Verificar permisos de la ceremonia','ceremonia',['Revisar documentos requeridos','Confirmar disponibilidad del lugar'],110],
  ['Preparar protocolo de contingencia','riesgos',['Identificar riesgos prioritarios','Definir contactos ante imprevistos'],95],
  ['Realizar segunda confirmación de asistencia','invitados',['Contactar invitados con respuesta pendiente','Actualizar asistentes confirmados'],80],
  ['Proponer distribución de mesas','invitados',['Agrupar familias y amistades','Verificar capacidad de cada mesa'],65],
  ['Confirmar cantidad final con catering','proveedores',['Validar asistentes definitivos','Confirmar restricciones alimentarias','Coordinar instalación del servicio'],50],
  ['Revisar vencimientos de pagos','presupuesto',['Contrastar cuotas y vencimientos','Coordinar pagos pendientes'],40],
  ['Aprobar plano de montaje','logistica',['Validar ubicación de mesas y proveedores','Confirmar accesos y circulación'],30],
  ['Reconfirmar proveedores del evento','proveedores',['Confirmar horarios de llegada','Compartir contactos de coordinación'],21],
  ['Distribuir timing al equipo','logistica',['Revisar duración de momentos clave','Compartir versión aprobada'],14],
  ['Preparar kit para imprevistos','riesgos',['Reunir artículos de emergencia','Designar responsable del kit'],7],
  ['Realizar reunión operativa final','logistica',['Repasar responsables y contactos','Resolver pendientes de montaje'],3],
  ['Supervisar preparación del evento','ejecucion',['Revisar montaje y accesos','Confirmar presencia de proveedores'],0],
  ['Revisar entregables posteriores','cierre',['Confirmar entrega de fotografías','Recopilar observaciones de la pareja'],-8],
  ['Cerrar pagos y contratos','cierre',['Verificar saldos finales','Organizar comprobantes disponibles'],-15],
  ['Registrar lecciones de la celebración','cierre',['Recoger comentarios de los involucrados','Documentar oportunidades de mejora'],-20],
];

function dia(fecha: string): Date { return new Date(`${fecha}T00:00:00.000Z`); }
function sumar(fecha: Date, minutos: number): Date { return new Date(fecha.getTime() + minutos * 60000); }
function lista(rows: Fila[], id: string, valor: number): Fila[] { return rows.filter((x) => Number(x[id]) === valor); }

/** Detecta ciclos y ordena sin depender del orden físico de las filas. */
export function ordenarPorDependencias<T>(items: T[], clave: (x: T) => number, deps: Array<{ pre: number; suc: number }>): T[] {
  const ids = new Set(items.map(clave)); const pendientes = new Map(items.map((x) => [clave(x), x]));
  const resultado: T[] = [];
  while (pendientes.size) {
    const listos = [...pendientes].filter(([id]) => !deps.some((d) => d.suc === id && ids.has(d.pre) && pendientes.has(d.pre)));
    if (!listos.length) throw new Error('Las dependencias aplicables contienen un ciclo.');
    for (const [id, item] of listos) { resultado.push(item); pendientes.delete(id); }
  }
  return resultado;
}

/** No abre ni confirma transacciones; el llamador comparte la del Bloque 1. */
export async function crearCronogramasDemo(cliente: ClienteDemo, matrimonios: MatrimonioDemoContexto[], instante = new Date()): Promise<CronogramaDemoContexto[]> {
  const [plantillas, checks, tiposActividad, vinculosEdt, deps, hitos, hitosAct, timing, tiposTiming, depsTiming] = await (async () => { const resultados = [];
    // pg.Client ejecuta las consultas en una única conexión transaccional.
    for (const consulta of [
    'SELECT * FROM public.cr_plantilla_actividad WHERE activo = true ORDER BY orden, id_plantilla_actividad',
    'SELECT * FROM public.cr_plantilla_actividad_checklist WHERE activo = true ORDER BY orden',
    'SELECT * FROM public.cr_plantilla_actividad_tipo_ceremonia',
    'SELECT * FROM public.cr_plantilla_actividad_edt',
    'SELECT * FROM public.cr_plantilla_dependencia',
    'SELECT * FROM public.cr_plantilla_hito WHERE activo = true ORDER BY orden',
    'SELECT * FROM public.cr_plantilla_hito_actividad',
    'SELECT * FROM public.cr_plantilla_timing WHERE activo = true ORDER BY orden',
    'SELECT * FROM public.cr_plantilla_timing_tipo_ceremonia',
    'SELECT * FROM public.cr_plantilla_timing_dependencia',
  ]) resultados.push(await cliente.query(consulta)); return resultados; })();
  if (!plantillas.rows.length || !hitos.rows.length || !timing.rows.length) throw new Error('Faltan plantillas de cronograma, hitos o timing.');
  const fechas = new CronogramaDateService(); const salida: CronogramaDemoContexto[] = [];
  for (const m of matrimonios) {
    const contexto: CronogramaDemoContexto = { idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,actividades:[],hitos:[],checklists:[],dependencias:[],timing:[],dependenciasTiming:[],actividadesPorArea:{} };
    salida.push(contexto);
    if (m.faseCodigo === 'BORRADOR') continue;
    const existentes = await cliente.query('SELECT 1 FROM public.cr_actividad WHERE id_proyecto = $1 LIMIT 1', [m.idProyecto]);
    if (existentes.rows.length) throw new Error(`El proyecto ${m.idProyecto} ya tiene actividades.`);
    const proyecto = await cliente.query('SELECT fecha_inicio FROM public.gp_proyecto WHERE "idProyecto" = $1', [m.idProyecto]);
    const inicioProyecto = new Date(proyecto.rows[0].fecha_inicio); const boda = dia(m.fechaMatrimonio);
    const origenEdt = new Set(m.elementosEdt.map((e) => e.idElementoOrigen).filter(Boolean));
    const aplicables = plantillas.rows.filter((p) => {
      const tipos = lista(tiposActividad.rows,'id_plantilla_actividad',p.id_plantilla_actividad);
      const edt = lista(vinculosEdt.rows,'id_plantilla_actividad',p.id_plantilla_actividad);
      return (!tipos.length || tipos.some((t) => Number(t.id_tipo_ceremonia) === m.idTipoCeremonia)) && (!edt.length || edt.some((e) => origenEdt.has(e.id_elemento_edt)));
    });
    const relacionados = deps.rows.map((d) => ({pre:Number(d.id_actividad_predecesora),suc:Number(d.id_actividad_sucesora)}));
    const ordenadas = ordenarPorDependencias(aplicables,(p) => Number(p.id_plantilla_actividad),relacionados);
    const porPlantilla = new Map<number, Actividad>();
    const guardarActividad = async (id: string, nombre: string, descripcion: string | null, finOriginal: Date, plantilla: Fila | null, area: string, orden: number, checklist: Fila[]) => {
      const predecesoras = plantilla ? deps.rows.filter((d) => Number(d.id_actividad_sucesora) === Number(plantilla.id_plantilla_actividad)).map((d) => ({ d, a:porPlantilla.get(Number(d.id_actividad_predecesora)) })).filter((x) => x.a) : [];
      let fin = finOriginal;
      let inicio = fechas.calcularPeriodoActividad(inicioProyecto, fin, Number(plantilla?.duracion_estimada_dias ?? 0)).fechaInicio;
      for (const pre of predecesoras) {
        const minimo = sumar(pre.a!.fin, Number(pre.d.dias_desfase || 0)*1440);
        if (minimo > inicio) { fin = new Date(fin.getTime() + minimo.getTime() - inicio.getTime()); inicio = minimo; }
      }
      const completada = m.faseCodigo !== 'INICIO' && fin.getTime() < instante.getTime() && predecesoras.every((x) => x.a!.estado === 'COMPLETADA');
      const enProceso = !completada && m.faseCodigo !== 'INICIO' && m.faseCodigo !== 'CIERRE' && orden % 7 === 0 && predecesoras.every((x) => x.a!.estado === 'COMPLETADA');
      const estado = completada ? 'COMPLETADA' : enProceso ? 'EN_PROCESO' : 'PENDIENTE';
      const edt = plantilla ? lista(vinculosEdt.rows,'id_plantilla_actividad',Number(plantilla.id_plantilla_actividad)).map((e) => m.elementosEdt.find((n) => n.idElementoOrigen === e.id_elemento_edt)?.id).filter((x): x is string => !!x) : [];
      await cliente.query(`INSERT INTO public.cr_actividad (id_actividad,id_proyecto,id_plantilla_actividad,nombre,descripcion,entregable,fecha_inicio,fecha_fin,prioridad,estado,id_usuario_responsable,responsable_texto,orden,modificado_manualmente,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,now())`, [id,m.idProyecto,plantilla?.id_plantilla_actividad ?? null,nombre,descripcion,plantilla?.entregable ?? null,inicio,fin,plantilla?.prioridad ?? null,estado,m.responsables[orden % m.responsables.length],plantilla?.responsable_sugerido ?? null,orden,!plantilla]);
      const a: Actividad = {id,plantilla:plantilla ? Number(plantilla.id_plantilla_actividad) : null,nombre,fin,inicio,estado,area,orden,edt}; contexto.actividades.push(a); (contexto.actividadesPorArea[area] ??= []).push(id);
      for (let j=0;j<checklist.length;j++) { const c=checklist[j]; const idCheck=idDemo(m.idWeddingPlanner,`b2-check-${m.idProyecto}-${id}`,j); const checkCompleto=completada || (enProceso && j===0 && checklist.length>1); await cliente.query(`INSERT INTO public.cr_actividad_checklist (id_actividad_checklist,id_actividad,id_plantilla_checklist,descripcion,orden,obligatorio,completado,fecha_completado,id_usuario_completo,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,now())`,[idCheck,id,c.id_plantilla_checklist ?? null,c.descripcion,j+1,c.obligatorio ?? true,checkCompleto,checkCompleto ? (completada ? fin : instante) : null,checkCompleto ? m.idWeddingPlanner : null]); contexto.checklists.push({id:idCheck,idActividad:id}); }
      return a;
    };
    for (const p of ordenadas) {
      const idPlantilla=Number(p.id_plantilla_actividad); const fin=fechas.calcularFechaObjetivo(inicioProyecto,boda,p.tipo_temporal as TipoTemporalCronograma,Number(p.dias_antes_base ?? 0),p.dias_antes_minimo);
      const a=await guardarActividad(idDemo(m.idWeddingPlanner,`b2-actividad-${m.idProyecto}`,idPlantilla),p.nombre,null,fin,p,'plantilla',Number(p.orden),lista(checks.rows,'id_plantilla_actividad',idPlantilla)); porPlantilla.set(idPlantilla,a);
    }
    for (let i=0;i<(m.faseCodigo==='INICIO'? 3:personalizadas.length);i++) { const [nombre,area,tareas,dias]=personalizadas[i]; const fin=sumar(boda,-dias*1440); await guardarActividad(idDemo(m.idWeddingPlanner,`b2-personalizada-${m.idProyecto}`,i),nombre,`Coordinación de ${nombre.toLowerCase()} para ${m.pareja[0].nombre} y ${m.pareja[1].nombre}.`,fin,null,area,100+i,tareas.map((descripcion)=>({descripcion,obligatorio:true}))); }
    for (const d of deps.rows) { const pre=porPlantilla.get(Number(d.id_actividad_predecesora)); const suc=porPlantilla.get(Number(d.id_actividad_sucesora)); if(!pre||!suc)continue; const id=idDemo(m.idWeddingPlanner,`b2-dep-${m.idProyecto}`,`${pre.id}:${suc.id}`); await cliente.query(`INSERT INTO public.cr_dependencia (id_dependencia,id_actividad_predecesora,id_actividad_sucesora,tipo_dependencia,dias_desfase) VALUES ($1,$2,$3,$4,$5)`,[id,pre.id,suc.id,d.tipo_dependencia,d.dias_desfase]); contexto.dependencias.push({id,predecesora:pre.id,sucesora:suc.id}); }
    if (m.faseCodigo !== 'INICIO') {
      for (const [antes, despues] of [[13,14],[14,19],[19,20],[19,21],[18,21],[21,24],[24,25],[25,27]]) {
        const pre=contexto.actividades.find((a)=>a.id===idDemo(m.idWeddingPlanner,`b2-personalizada-${m.idProyecto}`,antes))!;
        const suc=contexto.actividades.find((a)=>a.id===idDemo(m.idWeddingPlanner,`b2-personalizada-${m.idProyecto}`,despues))!;
        if(pre.fin>suc.inicio)throw new Error('Las fechas de una dependencia personalizada no son compatibles.');
        const id=idDemo(m.idWeddingPlanner,`b2-dep-${m.idProyecto}`,`${pre.id}:${suc.id}`);
        await cliente.query("INSERT INTO public.cr_dependencia (id_dependencia,id_actividad_predecesora,id_actividad_sucesora,tipo_dependencia,dias_desfase) VALUES ($1,$2,$3,'FINISH_TO_START',0)",[id,pre.id,suc.id]);
        contexto.dependencias.push({id,predecesora:pre.id,sucesora:suc.id});
      }
    }
    for (const h of hitos.rows) {
      const idPlantilla=Number(h.id_plantilla_hito); const explicitas=lista(hitosAct.rows,'id_plantilla_hito',idPlantilla); const relaciones=explicitas.length?explicitas:plantillas.rows.filter((p)=>Number(p.id_plantilla_hito)===idPlantilla); const asociados=relaciones.map((r)=>porPlantilla.get(Number(r.id_plantilla_actividad))).filter((a):a is Actividad=>!!a);
      if(relaciones.length && !asociados.length)continue;
      let objetivo=fechas.calcularFechaObjetivo(inicioProyecto,boda,h.tipo_temporal as TipoTemporalCronograma,Number(h.dias_antes_base??0),h.dias_antes_minimo); if(asociados.length && h.tipo_temporal!=='DIA_EVENTO')objetivo=new Date(Math.max(...asociados.map((a)=>a.fin.getTime())));
      const estado=asociados.length && asociados.every((a)=>a.estado==='COMPLETADA')?'COMPLETADO':'PENDIENTE'; const id=idDemo(m.idWeddingPlanner,`b2-hito-${m.idProyecto}`,idPlantilla);
      await cliente.query(`INSERT INTO public.cr_hito (id_hito,id_proyecto,id_plantilla_hito,nombre,criterio_aceptacion,fecha_objetivo,estado,orden,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,now())`,[id,m.idProyecto,idPlantilla,h.nombre,h.criterio_aceptacion,objetivo,estado,h.orden]);
      for(const a of asociados)await cliente.query('INSERT INTO public.cr_hito_actividad (id_hito,id_actividad) VALUES ($1,$2)',[id,a.id]); contexto.hitos.push({id,plantilla:idPlantilla,actividades:asociados.map((a)=>a.id)});
    }
    if(m.faseCodigo!=='INICIO'){
      const indices=[19,20,21]; const asociados=indices.map((i)=>contexto.actividades.find((a)=>a.id===idDemo(m.idWeddingPlanner,`b2-personalizada-${m.idProyecto}`,i))!);
      const id=idDemo(m.idWeddingPlanner,`b2-hito-personalizado-${m.idProyecto}`,1);
      const fecha=new Date(Math.max(...asociados.map((a)=>a.fin.getTime()))); const estado=asociados.every((a)=>a.estado==='COMPLETADA')?'COMPLETADO':'PENDIENTE';
      await cliente.query(`INSERT INTO public.cr_hito (id_hito,id_proyecto,nombre,criterio_aceptacion,fecha_objetivo,estado,orden,modificado_manualmente,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,100,true,true,now())`,[id,m.idProyecto,'Asistencia y catering coordinados','Segunda confirmación, distribución de mesas y cantidad final comunicadas.',fecha,estado]);
      for(const a of asociados)await cliente.query('INSERT INTO public.cr_hito_actividad (id_hito,id_actividad) VALUES ($1,$2)',[id,a.id]);
      contexto.hitos.push({id,plantilla:null,actividades:asociados.map((a)=>a.id)});
    }
    if (!['MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].includes(m.faseCodigo)) continue;
    const timings=timing.rows.filter((t)=>{const tipos=lista(tiposTiming.rows,'id_plantilla_timing',Number(t.id_plantilla_timing));return !tipos.length||tipos.some((x)=>Number(x.id_tipo_ceremonia)===m.idTipoCeremonia);});
    const aristas=depsTiming.rows.map((d)=>({pre:Number(d.id_timing_predecesor),suc:Number(d.id_timing_sucesor)}));
    const ordenTiming=ordenarPorDependencias(timings,(t)=>Number(t.id_plantilla_timing),aristas);
    const mapTiming=new Map<number,{id:string;inicio:Date;fin:Date}>(); let cursor=new Date(`${m.fechaMatrimonio}T11:00:00.000Z`);
    for(const t of ordenTiming){const numero=Number(t.id_plantilla_timing);const id=idDemo(m.idWeddingPlanner,`b2-timing-${m.idProyecto}`,numero); const inicio=cursor; const fin=sumar(inicio,Number(t.duracion_minutos)); cursor=sumar(fin,Number(t.tiempo_extra_minutos??0)); const estado=m.faseCodigo==='CIERRE'||(m.faseCodigo==='EJECUCION'&&fin<=instante)?'COMPLETADA':m.faseCodigo==='EJECUCION'&&inicio<=instante?'EN_PROCESO':'PENDIENTE'; await cliente.query(`INSERT INTO public.cr_timing (id_timing,id_proyecto,id_plantilla_timing,actividad,fecha_hora_inicio,fecha_hora_fin,duracion_minutos,tipo_horario,tiempo_extra_minutos,id_usuario_responsable,responsable_texto,lista_verificacion,estado,orden,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::json,$13,$14,true,now())`,[id,m.idProyecto,numero,t.actividad,inicio,fin,t.duracion_minutos,t.tipo_horario,t.tiempo_extra_minutos,m.idWeddingPlanner,t.responsable_sugerido,JSON.stringify(t.lista_verificacion),estado,t.orden]); const valor={id,inicio,fin};mapTiming.set(numero,valor);contexto.timing.push({...valor,plantilla:numero});}
    for(const d of depsTiming.rows){const pre=mapTiming.get(Number(d.id_timing_predecesor));const suc=mapTiming.get(Number(d.id_timing_sucesor));if(!pre||!suc)continue;const result=await cliente.query('INSERT INTO public.cr_timing_dependencia (id_timing_predecesor,id_timing_sucesor,tipo_dependencia,minutos_desfase) VALUES ($1,$2,$3,$4) RETURNING id_timing_dependencia',[pre.id,suc.id,d.tipo_dependencia,d.minutos_desfase]);contexto.dependenciasTiming.push({id:Number(result.rows[0].id_timing_dependencia),predecesora:pre.id,sucesora:suc.id});}
    const extras: Array<[string,number,string[]]> = [['Revisión de objetos personales y documentos',15,['Confirmar documentos y anillos','Asignar custodia de objetos personales']],['Coordinación de despedida de invitados',20,['Confirmar transporte de invitados','Revisar objetos olvidados']],['Retiro y entrega del local',25,['Coordinar retiro de proveedores','Verificar inventario del recinto']],['Cierre operativo de la jornada',15,['Confirmar entrega del recinto','Registrar incidencias del evento']]];
    let anterior=contexto.timing.at(-1);
    for(let k=0;k<extras.length;k++){const [nombre,duracion,tareas]=extras[k];const id=idDemo(m.idWeddingPlanner,`b2-timing-extra-${m.idProyecto}`,k);const inicio=cursor;const fin=sumar(inicio,duracion);cursor=fin;const estado=m.faseCodigo==='CIERRE'||(m.faseCodigo==='EJECUCION'&&fin<=instante)?'COMPLETADA':m.faseCodigo==='EJECUCION'&&inicio<=instante?'EN_PROCESO':'PENDIENTE';await cliente.query(`INSERT INTO public.cr_timing (id_timing,id_proyecto,actividad,fecha_hora_inicio,fecha_hora_fin,duracion_minutos,tipo_horario,tiempo_extra_minutos,id_usuario_responsable,lista_verificacion,estado,orden,modificado_manualmente,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'FLEXIBLE',0,$7,$8::json,$9,$10,true,true,now())`,[id,m.idProyecto,nombre,inicio,fin,duracion,m.idWeddingPlanner,JSON.stringify(tareas),estado,100+k]);const nuevo={id,plantilla:null,inicio,fin};contexto.timing.push(nuevo);if(anterior){const rel=await cliente.query("INSERT INTO public.cr_timing_dependencia (id_timing_predecesor,id_timing_sucesor,tipo_dependencia,minutos_desfase) VALUES ($1,$2,'FINISH_TO_START',0) RETURNING id_timing_dependencia",[anterior.id,id]);contexto.dependenciasTiming.push({id:Number(rel.rows[0].id_timing_dependencia),predecesora:anterior.id,sucesora:id});}anterior=nuevo;}
  }
  return salida;
}
