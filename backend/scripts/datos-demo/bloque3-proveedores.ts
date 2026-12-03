import { ClienteDemo } from './conexion';
import { idDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';

export interface ServicioDemo { idServicio: number; idCategoria: number; codigoCategoria: string; nombre: string; montoReferencial: number }
export interface ProveedorDemo { idProveedor: string; nombre: string; codigoCategoria: string; servicios: ServicioDemo[] }
export interface RelacionProveedorDemo {
  idMatrimonio: string; idProyecto: string; idProveedor: string; idMatrimonioProveedor: string;
  estado: 'CONSIDERADO'|'SELECCIONADO'|'DESCARTADO'; favorito: boolean; prioridad: 'ALTA'|'MEDIA'|'BAJA';
  servicios: ServicioDemo[]; idDisponibilidad: string; idReserva: string | null; idEvaluacion: string | null;
  idSeguimiento: string; actividadesRelacionadas: string[];
  idPresupuesto: string | null; costos: Array<{ idCosto:string; idServicio:number; idCategoriaPresupuesto:number; monto:number }>;
}
export interface ProveedoresDemoContexto { proveedores: ProveedorDemo[]; relaciones: RelacionProveedorDemo[] }

type CategoriaBase = { codigo:string; nombres:[string,string,string]; servicio:string; descripcion:string; precio:number };
export const directorioBase: CategoriaBase[] = [
  {codigo:'LOCAL',nombres:['Casa Magnolia Eventos','Jardines del Olivar','Hacienda Las Acacias'],servicio:'Alquiler de espacio para celebración',descripcion:'Uso del recinto y coordinación de montaje',precio:8500},
  {codigo:'CATERING',nombres:['Mesa de Olivo Catering','Sabores de la Casona','Menta y Mantel'],servicio:'Servicio de banquete',descripcion:'Menú de celebración y atención de mesa',precio:11000},
  {codigo:'FOTOGRAFIA',nombres:['Luz de Abril Fotografía','Estudio Bruma Nupcial','Mirada de Jazmín'],servicio:'Cobertura fotográfica del matrimonio',descripcion:'Registro de preparativos y momentos principales',precio:3800},
  {codigo:'VIDEO',nombres:['Luna Clara Films','Cine de Lavanda','Balcón Nupcial Audiovisual'],servicio:'Filmación de la celebración',descripcion:'Cobertura audiovisual y entrega editada',precio:3600},
  {codigo:'DECORACION',nombres:['Atelier Nardo Decoración','Dalia y Encaje','Estación Buganvilla'],servicio:'Diseño y montaje decorativo',descripcion:'Concepto visual y montaje de espacios',precio:4100},
  {codigo:'FLORES',nombres:['Flores de Abril Atelier','Casa Azahar Floral','Pétalos del Valle'],servicio:'Diseño floral para celebración',descripcion:'Arreglos de mesa y piezas florales',precio:3100},
  {codigo:'DJ',nombres:['Aurora DJ Eventos','Ritmo de Jazmín','Estudio Pista Clara'],servicio:'Música y animación con DJ',descripcion:'Selección musical y coordinación de pista',precio:2500},
  {codigo:'TORTA',nombres:['Dulce Azucena Pastelería','Vainilla del Jardín','Taller de Merengue'],servicio:'Torta de celebración',descripcion:'Diseño y entrega de torta nupcial',precio:1500},
  {codigo:'BAR',nombres:['Bar Cítrico Eventos','Coctelería Naranjo','Barra del Laurel'],servicio:'Barra de cócteles',descripcion:'Preparación de bebidas y servicio de barra',precio:2800},
  {codigo:'TRANSPORTE',nombres:['Ruta de los Olivos','Traslados Alameda','Camino de Azahar'],servicio:'Transporte para la celebración',descripcion:'Traslados coordinados para los participantes',precio:1800},
  {codigo:'INVITACIONES',nombres:['Papel de Gardenia','Carta de Olivo','Tinta de Peonía'],servicio:'Diseño de invitaciones',descripcion:'Diseño y producción de papelería',precio:1100},
  {codigo:'CEREMONIA',nombres:['Espacio Los Cipreses','Capilla del Valle','Atrio de San Telmo'],servicio:'Espacio para ceremonia',descripcion:'Coordinación y acondicionamiento del espacio',precio:2200},
  {codigo:'CORO',nombres:['Voces de Azahar','Coro del Olivar','Armonía de Lino'],servicio:'Acompañamiento musical de ceremonia',descripcion:'Ensayo y repertorio para la ceremonia',precio:1300},
  {codigo:'MOBILIARIO',nombres:['Mobiliario Laurel','Mesas del Jardín','Casa Lino Eventos'],servicio:'Alquiler de mobiliario',descripcion:'Mesas y sillas para recepción',precio:3200},
  {codigo:'ILUMINACION',nombres:['Luz de Verbena','Ilumina Magnolia','Cielo de Lámparas'],servicio:'Iluminación ambiental',descripcion:'Montaje y operación de iluminación decorativa',precio:2400},
  {codigo:'SONIDO',nombres:['Sonido Arrayán','Audio del Mirador','Frecuencia Laurel'],servicio:'Sonido para ceremonia y recepción',descripcion:'Equipos, instalación y soporte técnico',precio:2500},
];

export function validarContextos(matrimonios:MatrimonioDemoContexto[],cronogramas:CronogramaDemoContexto[]):void {
  if(matrimonios.length!==6 || cronogramas.length!==6 || new Set(matrimonios.map((m)=>m.idMatrimonio)).size!==6) throw new Error('Se requieren los seis matrimonios y cronogramas sin duplicados.');
  if(matrimonios.some((m)=>!cronogramas.some((c)=>c.idProyecto===m.idProyecto && c.idMatrimonio===m.idMatrimonio))) throw new Error('Los contextos de cronograma no corresponden a los matrimonios.');
  if(new Set(matrimonios.map((m)=>m.idWeddingPlanner)).size!==1) throw new Error('Los matrimonios deben pertenecer al mismo Wedding Planner.');
}

/** Usa la transacción del llamador. No crea pagos ni compromisos. */
export async function crearProveedoresDemo(cliente:ClienteDemo, matrimonios:MatrimonioDemoContexto[], cronogramas:CronogramaDemoContexto[]):Promise<ProveedoresDemoContexto> {
  validarContextos(matrimonios,cronogramas);
  const wp=matrimonios[0].idWeddingPlanner;
  const ids=directorioBase.flatMap((categoria)=>categoria.nombres.map((_,i)=>idDemo(wp,`b3-proveedor-${categoria.codigo}`,i)));
  const preexistentes=await cliente.query('SELECT id_proveedor FROM public.pv_proveedor WHERE id_proveedor=ANY($1::uuid[])',[ids]);
  if(preexistentes.rows.length)throw new Error('Ya existe parte del directorio de demostración para este Wedding Planner.');
  const categorias=await cliente.query('SELECT id_categoria_servicio,codigo,nombre FROM public.pv_categoria_servicio WHERE activo=true');
  const categoriaPorCodigo=new Map(categorias.rows.map((r)=>[String(r.codigo),Number(r.id_categoria_servicio)]));
  const nombresCategorias=new Map(categorias.rows.map((r)=>[String(r.codigo),String(r.nombre)]));
  for(const c of directorioBase)if(!categoriaPorCodigo.has(c.codigo))throw new Error(`Falta la categoría de servicio activa ${c.codigo}.`);
  const proveedores:ProveedorDemo[]=[];
  for(const cat of directorioBase){
    for(let i=0;i<cat.nombres.length;i++){
      const id=idDemo(wp,`b3-proveedor-${cat.codigo}`,i);const nombre=cat.nombres[i];const idCategoria=categoriaPorCodigo.get(cat.codigo)!;
      await cliente.query(`INSERT INTO public.pv_proveedor (id_proveedor,tipo_proveedor,nombre_comercial,descripcion,correo_contacto,direccion,observaciones,activo,updated_at) VALUES ($1,'EMPRESA',$2,$3,$4,$5,$6,true,now())`,[id,nombre,`${cat.descripcion}. Atención a matrimonios en Lima.`,`proveedor.${id}@example.invalid`,['Miraflores, Lima','Barranco, Lima','San Isidro, Lima'][i],['Atención con cita previa.','Coordinación por correo de lunes a sábado.','Propuestas ajustables al alcance del evento.'][i]]);
      const servicios:ServicioDemo[]=[];
      // La contratación existente sincroniza todos los servicios activos; se
      // registra una sola propuesta activa por proveedor para evitar duplicar paquetes alternativos como costos contratados.
      const monto=Math.round(cat.precio*[0.85,1,1.18][i]);
      const servicio=await cliente.query(`INSERT INTO public.pv_proveedor_servicio (id_proveedor,id_categoria_servicio,nombre,descripcion,costo_referencial,moneda,unidad_precio,activo,updated_at) VALUES ($1,$2,$3,$4,$5,'PEN','evento',true,now()) RETURNING id_proveedor_servicio`,[id,idCategoria,cat.servicio,`${cat.descripcion}. ${['Propuesta esencial','Propuesta integral','Propuesta personalizada'][i]}.`,monto]);
      servicios.push({idServicio:Number(servicio.rows[0].id_proveedor_servicio),idCategoria,codigoCategoria:cat.codigo,nombre:cat.servicio,montoReferencial:monto});
      proveedores.push({idProveedor:id,nombre,codigoCategoria:cat.codigo,servicios});
    }
  }
  const relaciones:RelacionProveedorDemo[]=[];
  for(let indice=0;indice<matrimonios.length;indice++){
    const m=matrimonios[indice];if(m.faseCodigo==='BORRADOR')continue;
    const cronograma=cronogramas.find((c)=>c.idProyecto===m.idProyecto)!;
    const candidatos=directorioBase.filter((cat)=>m.alcance.includes(cat.codigo));
    const seleccionados=m.faseCodigo==='INICIO'?0:m.faseCodigo==='PLANIFICACION'?Math.min(3,candidatos.length):Math.min(12,candidatos.length);
    const porAsociar:Array<{p:ProveedorDemo;estado:RelacionProveedorDemo['estado'];favorito:boolean}>=[];
    const categoriasIncluidas=m.faseCodigo==='INICIO'?candidatos.slice(0,2):candidatos;
    for(let k=0;k<categoriasIncluidas.length;k++){
      const cat=categoriasIncluidas[k]; const grupo=proveedores.filter((p)=>p.codigoCategoria===cat.codigo);const principal=(indice+k)%3;
      porAsociar.push({p:grupo[principal],estado:k<seleccionados?'SELECCIONADO':'CONSIDERADO',favorito:k%3===0});
      if(porAsociar.length<20)porAsociar.push({p:grupo[(principal+1)%3],estado:k===categoriasIncluidas.length-1&&indice>=3?'DESCARTADO':'CONSIDERADO',favorito:k%4===0});
    }
    let idPresupuesto:string|null=null;
    const categoriasPresupuesto=new Map<number,number>();
    if(seleccionados>0){idPresupuesto=idDemo(wp,'b3-presupuesto',m.idMatrimonio);const existente=await cliente.query('SELECT id_presupuesto FROM public.pr_presupuesto WHERE id_matrimonio=$1',[m.idMatrimonio]);if(existente.rows.length)throw new Error('El matrimonio ya tiene presupuesto; no se sobrescribirá.');await cliente.query("INSERT INTO public.pr_presupuesto (id_presupuesto,id_matrimonio,monto_total,moneda,activo,updated_at) VALUES ($1,$2,$3,'PEN',true,now())",[idPresupuesto,m.idMatrimonio,m.presupuestoInicial]);}
    for(let j=0;j<porAsociar.length;j++){
      const {p,estado,favorito}=porAsociar[j];const servicio=p.servicios[0];const idRelacion=idDemo(wp,`b3-relacion-${m.idMatrimonio}`,p.idProveedor);const prioridad=(j%3===0?'ALTA':j%3===1?'MEDIA':'BAJA') as RelacionProveedorDemo['prioridad'];
      await cliente.query(`INSERT INTO public.pv_matrimonio_proveedor (id_matrimonio_proveedor,id_matrimonio,id_proveedor,favorito,estado_seleccion,prioridad,observaciones,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,true,now())`,[idRelacion,m.idMatrimonio,p.idProveedor,favorito,estado,prioridad,estado==='SELECCIONADO'?'Servicio confirmado para la celebración.':'Alternativa para revisión y comparación.']);
      const idDisponibilidad=idDemo(wp,`b3-disponibilidad-${m.idMatrimonio}`,p.idProveedor);const disponible=estado==='SELECCIONADO'||j%6!==5;
      await cliente.query(`INSERT INTO public.pv_disponibilidad_proveedor (id_disponibilidad_proveedor,id_proveedor,id_proveedor_servicio,fecha,disponible,hora_inicio,hora_fin,observacion,activo,updated_at) VALUES ($1,$2,$3,$4::date::timestamp AT TIME ZONE 'UTC',$5,'09:00','20:00',$6,true,now())`,[idDisponibilidad,p.idProveedor,servicio.idServicio,m.fechaMatrimonio,disponible,disponible?'Disponibilidad consultada para la fecha del evento.':'Fecha ocupada; consultar alternativas.']);
      let idReserva:string|null=null; if(disponible && (estado==='SELECCIONADO'||j%5===0)){idReserva=idDemo(wp,`b3-reserva-${m.idMatrimonio}`,p.idProveedor);await cliente.query(`INSERT INTO public.pv_reserva_proveedor (id_reserva_proveedor,id_matrimonio_proveedor,id_proveedor_servicio,fecha,estado,observacion,activo,updated_at) VALUES ($1,$2,$3,$4::date::timestamp AT TIME ZONE 'UTC',$5,$6,true,now())`,[idReserva,idRelacion,servicio.idServicio,m.fechaMatrimonio,estado==='SELECCIONADO'?'CONFIRMADA':'SOLICITADA','Coordinación para el día de la boda.']);}
      const idSeguimiento=idDemo(wp,`b3-seguimiento-${m.idMatrimonio}`,p.idProveedor);await cliente.query(`INSERT INTO public.pv_seguimiento_proveedor (id_seguimiento_proveedor,id_matrimonio_proveedor,tipo,titulo,descripcion,completado,id_usuario,activo,updated_at) VALUES ($1,$2,'CHECKLIST',$3,$4,$5,$6,true,now())`,[idSeguimiento,idRelacion,'Revisar propuesta y disponibilidad',`Confirmar condiciones de ${servicio.nombre.toLowerCase()}.`,estado==='SELECCIONADO',wp]);
      let idEvaluacion:string|null=null;if(m.faseCodigo==='CIERRE'&&estado==='SELECCIONADO'){idEvaluacion=idDemo(wp,`b3-evaluacion-${m.idMatrimonio}`,p.idProveedor);await cliente.query(`INSERT INTO public.pv_evaluacion_proveedor (id_evaluacion_proveedor,id_matrimonio_proveedor,calificacion,resena,activo,updated_at) VALUES ($1,$2,$3,$4,true,now())`,[idEvaluacion,idRelacion,4+j%2,'Servicio realizado conforme a lo coordinado con el equipo.']);}
      const costos:RelacionProveedorDemo['costos']=[];
      if(estado==='SELECCIONADO'&&idPresupuesto){
        let idCategoria=categoriasPresupuesto.get(servicio.idCategoria);
        if(!idCategoria){const categoria=await cliente.query(`INSERT INTO public.pr_categoria_presupuesto (id_presupuesto,id_categoria_servicio,codigo,nombre,monto_asignado,activo,updated_at) VALUES ($1,$2,$3,$4,0,true,now()) RETURNING id_categoria_presupuesto`,[idPresupuesto,servicio.idCategoria,`PV_${servicio.idCategoria}`,nombresCategorias.get(p.codigoCategoria)]);idCategoria=Number(categoria.rows[0].id_categoria_presupuesto);categoriasPresupuesto.set(servicio.idCategoria,idCategoria);}
        const idCosto=idDemo(wp,`b3-costo-${m.idMatrimonio}`,servicio.idServicio);await cliente.query(`INSERT INTO public.pr_costo_proveedor (id_costo,id_presupuesto,id_categoria_presupuesto,id_matrimonio_proveedor,id_proveedor_servicio,concepto,monto_estimado,monto_real,estado,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$7,'CONTRATADO',true,now())`,[idCosto,idPresupuesto,idCategoria,idRelacion,servicio.idServicio,servicio.nombre,servicio.montoReferencial]);costos.push({idCosto,idServicio:servicio.idServicio,idCategoriaPresupuesto:idCategoria,monto:servicio.montoReferencial});
      }
      relaciones.push({idMatrimonio:m.idMatrimonio,idProyecto:m.idProyecto,idProveedor:p.idProveedor,idMatrimonioProveedor:idRelacion,estado,favorito,prioridad,servicios:p.servicios,idDisponibilidad,idReserva,idEvaluacion,idSeguimiento,actividadesRelacionadas:cronograma.actividadesPorArea.proveedores??[],idPresupuesto,costos});
    }
  }
  return {proveedores,relaciones};
}
