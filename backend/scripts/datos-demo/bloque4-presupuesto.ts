import { ClienteDemo } from './conexion';
import { hoyLima, idDemo, matrimoniosDemo } from './config';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';
import { ProveedoresDemoContexto } from './bloque3-proveedores';

export interface CostoDemoFinanciero { id:string; idCategoria:number; concepto:string; estimado:number; real:number; pagado:number; idRelacion:string|null; idServicio:number|null; reutilizado:boolean; estado:string }
export interface CompromisoDemo { id:string; idCosto:string; idActividad:string; monto:number; fecha:string; vencido:boolean }
export interface PresupuestoDemoContexto {
  idProyecto:string; idMatrimonio:string; fase:string; idPresupuesto:string|null; presupuestoInicial:number; presupuestoVigente:number;
  categorias:Array<{ id:number; codigo:string; nombre:string; asignado:number; comprometido:number }>;
  costos:CostoDemoFinanciero[]; pagos:Array<{id:string;idCosto:string;monto:number;tipo:string}>;
  compromisos:CompromisoDemo[]; seguimientos:string[]; actividadesPago:string[];
  alertas:{sobrepresupuesto:Array<{idCategoria:number;asignado:number;comprometido:number}>;desbalance:number;vencimientos:CompromisoDemo[]};
  resumen:{estimado:number;real:number;comprometido:number;pagado:number;saldo:number;disponible:number};
}

const extras:Array<[string,string,number]>=[
  ['Papelería de señalización para invitados','INVITACIONES',950],
  ['Prueba y ajustes de vestuario de la novia','VESTIDO',1400],
  ['Ajustes y accesorios del traje','TRAJE',850],
  ['Artículos de bienvenida para invitados','RECUERDOS',1200],
  ['Transporte adicional para familiares','TRANSPORTE',1700],
  ['Personal de apoyo durante el montaje','SEGURIDAD',1450],
  ['Limpieza posterior de los espacios','LIMPIEZA',1050],
  ['Postres para mesa dulce','POSTRES',1300],
  ['Alquiler de complementos de mesa','MOBILIARIO',1550],
  ['Ensayo y coordinación musical','DJ',900],
  ['Iluminación de áreas exteriores','ILUMINACION',1650],
  ['Impresión de menús y distribución de mesas','INVITACIONES',700],
  ['Kit de emergencia para la celebración','CONTINGENCIA',550],
  ['Coordinación de accesos y señalización','SEGURIDAD',800],
  ['Detalles florales para familiares','FLORES',1100],
  ['Movilidad para entrega de materiales','TRANSPORTE',650],
];

const redondear=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
const fechaRelativa=(base:string,dias:number)=>{const d=new Date(`${base}T00:00:00.000Z`);d.setUTCDate(d.getUTCDate()+dias);return d.toISOString().slice(0,10);};
export function totalCosto(estimado:number,real:number):number{return real>0?real:estimado;}

/** Ejecutar dentro de la transacción compartida de los bloques anteriores. */
export async function crearPresupuestosDemo(cliente:ClienteDemo, matrimonios:MatrimonioDemoContexto[], cronogramas:CronogramaDemoContexto[], proveedores:ProveedoresDemoContexto, instante=new Date()):Promise<PresupuestoDemoContexto[]> {
  if(matrimonios.length!==6||new Set(matrimonios.map((m)=>m.idMatrimonio)).size!==6)throw new Error('Se requieren los seis matrimonios demo distintos.');
  for(const m of matrimonios){
    const indice=matrimoniosDemo.findIndex((demo)=>demo.fase===m.faseCodigo);
    if(indice<0||m.idProyecto!==idDemo(m.idWeddingPlanner,'proyecto',indice)||m.idMatrimonio!==idDemo(m.idWeddingPlanner,'matrimonio',indice))throw new Error('El contexto incluye un matrimonio que no pertenece a este conjunto demo.');
    const propiedad=await cliente.query('SELECT 1 FROM public.gp_matrimonio m JOIN public.gp_proyecto p ON p."idProyecto"=m.id_proyecto WHERE m.id_matrimonio=$1 AND p."idProyecto"=$2 AND p.id_pm=$3',[m.idMatrimonio,m.idProyecto,m.idWeddingPlanner]);
    if(!propiedad.rows.length)throw new Error('No se pudo validar el propietario del matrimonio demo.');
  }
  const salida:PresupuestoDemoContexto[]=[];
  for(let i=0;i<matrimonios.length;i++){
    const m=matrimonios[i];const cronograma=cronogramas.find((c)=>c.idProyecto===m.idProyecto&&c.idMatrimonio===m.idMatrimonio);
    if(!cronograma)throw new Error('Falta el cronograma correspondiente al matrimonio.');
    const contexto:PresupuestoDemoContexto={idProyecto:m.idProyecto,idMatrimonio:m.idMatrimonio,fase:m.faseCodigo,idPresupuesto:null,presupuestoInicial:m.presupuestoInicial,presupuestoVigente:m.presupuestoInicial,categorias:[],costos:[],pagos:[],compromisos:[],seguimientos:[],actividadesPago:[],alertas:{sobrepresupuesto:[],desbalance:0,vencimientos:[]},resumen:{estimado:0,real:0,comprometido:0,pagado:0,saldo:0,disponible:0}};
    salida.push(contexto);if(m.faseCodigo==='BORRADOR')continue;
    const relaciones=proveedores.relaciones.filter((r)=>r.idMatrimonio===m.idMatrimonio && r.estado==='SELECCIONADO');
    const creados=relaciones.flatMap((r)=>r.costos);
    const presupuestos=new Set(relaciones.map((r)=>r.idPresupuesto).filter((x):x is string=>!!x));
    if(presupuestos.size>1 || relaciones.some((r)=>!r.idPresupuesto||r.costos.length!==r.servicios.length))throw new Error('Las contrataciones no tienen una sincronización presupuestaria coherente.');
    const existente=await cliente.query('SELECT id_presupuesto FROM public.pr_presupuesto WHERE id_matrimonio=$1',[m.idMatrimonio]);
    let idPresupuesto:string;
    if(presupuestos.size){idPresupuesto=[...presupuestos][0];if(idPresupuesto!==idDemo(m.idWeddingPlanner,'b3-presupuesto',m.idMatrimonio)||existente.rows.length!==1||existente.rows[0].id_presupuesto!==idPresupuesto)throw new Error('El presupuesto no coincide con el contexto del Bloque 3.');}
    else {if(existente.rows.length)throw new Error('Existe un presupuesto que no pertenece al contexto del Bloque 3.');idPresupuesto=idDemo(m.idWeddingPlanner,'b4-presupuesto',m.idMatrimonio);await cliente.query("INSERT INTO public.pr_presupuesto (id_presupuesto,id_matrimonio,monto_total,moneda,activo,updated_at) VALUES ($1,$2,$3,'PEN',true,now())",[idPresupuesto,m.idMatrimonio,m.presupuestoInicial]);}
    contexto.idPresupuesto=idPresupuesto;
    // El presupuesto vigente puede evolucionar sin alterar el importe inicial del proyecto.
    const factorVigente=m.faseCodigo==='PLANIFICACION'?1.05:m.faseCodigo==='MONITOREO_Y_CONTROL'?1.04:m.faseCodigo==='EJECUCION'?1.03:1;
    contexto.presupuestoVigente=redondear(m.presupuestoInicial*factorVigente);
    await cliente.query('UPDATE public.pr_presupuesto SET monto_total=$1,updated_at=now() WHERE id_presupuesto=$2 AND id_matrimonio=$3',[contexto.presupuestoVigente,idPresupuesto,m.idMatrimonio]);
    const codigos=[...new Set([...m.alcance.filter((x)=>x!=='CEREMONIA'&&x!=='CORO'),...extras.map((x)=>x[1])])];
    const limitar=m.faseCodigo==='INICIO'?4:16;
    const seleccion=codigos.filter((c)=>c!=='CONTINGENCIA').slice(0,limitar-1).concat('CONTINGENCIA');
    const catServicio=await cliente.query('SELECT id_categoria_servicio,codigo,nombre FROM public.pv_categoria_servicio WHERE activo=true');
    const porCodigo=new Map(catServicio.rows.map((r)=>[String(r.codigo),r]));
    const previas=await cliente.query('SELECT id_categoria_presupuesto,id_categoria_servicio,codigo,nombre FROM public.pr_categoria_presupuesto WHERE id_presupuesto=$1 AND activo=true',[idPresupuesto]);
    for(const r of previas.rows)contexto.categorias.push({id:Number(r.id_categoria_presupuesto),codigo:String(r.codigo),nombre:String(r.nombre),asignado:0,comprometido:0});
    for(const codigo of seleccion){
      const fuente=porCodigo.get(codigo);if(codigo!=='CONTINGENCIA'&&!fuente)throw new Error(`Categoría ${codigo} no disponible.`);
      const codigoDb=codigo==='CONTINGENCIA'?'CONTINGENCIA':`PV_${fuente!.id_categoria_servicio}`;
      if(contexto.categorias.some((c)=>c.codigo===codigoDb))continue;
      const nombre=codigo==='CONTINGENCIA'?'Contingencia':String(fuente!.nombre);
      const r=await cliente.query(`INSERT INTO public.pr_categoria_presupuesto (id_presupuesto,id_categoria_servicio,codigo,nombre,monto_asignado,activo,updated_at) VALUES ($1,$2,$3,$4,0,true,now()) RETURNING id_categoria_presupuesto`,[idPresupuesto,fuente?.id_categoria_servicio??null,codigoDb,nombre]);
      contexto.categorias.push({id:Number(r.rows[0].id_categoria_presupuesto),codigo:codigoDb,nombre,asignado:0,comprometido:0});
    }
    for(const costo of creados){
      if(costo.idCosto!==idDemo(m.idWeddingPlanner,`b3-costo-${m.idMatrimonio}`,costo.idServicio))throw new Error('El costo no pertenece al conjunto generado por el Bloque 3.');
      const encontrado=await cliente.query('SELECT * FROM public.pr_costo_proveedor WHERE id_costo=$1 AND id_presupuesto=$2 AND id_proveedor_servicio=$3 AND id_categoria_presupuesto=$4 AND activo=true',[costo.idCosto,idPresupuesto,costo.idServicio,costo.idCategoriaPresupuesto]);
      if(encontrado.rows.length!==1)throw new Error('No se encontró el costo que debía reutilizarse del Bloque 3.');
      const fila=encontrado.rows[0];const factor=[1,1.06,1.14,1.02][contexto.costos.length%4];const real=redondear(Number(fila.monto_estimado)*factor);
      await cliente.query("UPDATE public.pr_costo_proveedor SET monto_real=$1,estado='CONTRATADO',updated_at=now() WHERE id_costo=$2 AND id_presupuesto=$3",[real,costo.idCosto,idPresupuesto]);
      contexto.costos.push({id:costo.idCosto,idCategoria:costo.idCategoriaPresupuesto,concepto:String(fila.concepto),estimado:Number(fila.monto_estimado),real,pagado:0,idRelacion:String(fila.id_matrimonio_proveedor),idServicio:Number(fila.id_proveedor_servicio),reutilizado:true,estado:'CONTRATADO'});
    }
    const adicionales=m.faseCodigo==='INICIO'?4:m.faseCodigo==='PLANIFICACION'?12:16;
    for(let j=0;j<adicionales;j++){
      const [concepto,codigo,base]=extras[j];const fuente=porCodigo.get(codigo);const codigoDb=codigo==='CONTINGENCIA'?'CONTINGENCIA':fuente?`PV_${fuente.id_categoria_servicio}`:'';
      let categoria=contexto.categorias.find((c)=>c.codigo===codigoDb);
      if(!categoria){
        if(!fuente)throw new Error(`Falta la categoría ${codigo} necesaria para ${concepto}.`);
        const nombre=String(fuente.nombre);
        const creada=await cliente.query(`INSERT INTO public.pr_categoria_presupuesto (id_presupuesto,id_categoria_servicio,codigo,nombre,monto_asignado,activo,updated_at) VALUES ($1,$2,$3,$4,0,true,now()) RETURNING id_categoria_presupuesto`,[idPresupuesto,fuente.id_categoria_servicio,codigoDb,nombre]);
        categoria={id:Number(creada.rows[0].id_categoria_presupuesto),codigo:codigoDb,nombre,asignado:0,comprometido:0};contexto.categorias.push(categoria);
      }
      const estimado=redondear(base*(m.faseCodigo==='EJECUCION'?2.6:1+i*.09));const real=m.faseCodigo==='INICIO'||(m.faseCodigo==='PLANIFICACION'&&j%3===0)?0:redondear(estimado*[.95,1,1.12][j%3]);
      const id=idDemo(m.idWeddingPlanner,`b4-costo-${m.idMatrimonio}`,j);
      await cliente.query(`INSERT INTO public.pr_costo_proveedor (id_costo,id_presupuesto,id_categoria_presupuesto,concepto,monto_estimado,monto_real,estado,activo,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'PLANIFICADO',true,now())`,[id,idPresupuesto,categoria.id,concepto,estimado,real]);
      contexto.costos.push({id,idCategoria:categoria.id,concepto,estimado,real,pagado:0,idRelacion:null,idServicio:null,reutilizado:false,estado:'PLANIFICADO'});
    }
    const hoy=hoyLima(instante);
    for(let j=0;j<contexto.costos.length;j++){
      const costo=contexto.costos[j];const objetivo=totalCosto(costo.estimado,costo.real);
      const fraccion=m.faseCodigo==='CIERRE'?1:m.faseCodigo==='EJECUCION'?(j%4===0?1:.5):m.faseCodigo==='MONITOREO_Y_CONTROL'?(j%5===0?1:.3):m.faseCodigo==='PLANIFICACION'&&costo.reutilizado?.25:0;
      if(fraccion>0){
        const montoTotal=redondear(objetivo*fraccion);
        const dividir=j%3===0 && montoTotal>=2;
        const primero=dividir?redondear(montoTotal*.6):montoTotal;
        const partes=dividir?[primero,redondear(montoTotal-primero)]:[montoTotal];
        for(let parte=0;parte<partes.length;parte++){
          const monto=partes[parte];const id=idDemo(m.idWeddingPlanner,`b4-pago-${m.idMatrimonio}`,`${costo.id}:${parte}`);
          const fecha=fechaRelativa(hoy,(m.faseCodigo==='CIERRE'?-50:-20)+parte*7);
          const tipo=parte===1?(fraccion===1?'PAGO_FINAL':'CUOTA'):(fraccion===1&&!dividir?'PAGO_FINAL':'PAGO_INICIAL');
          await cliente.query(`INSERT INTO public.pr_pago (id_pago,id_costo,monto,fecha_pago,concepto,tipo,numero_cuota,activo,updated_at) VALUES ($1,$2,$3,$4::date::timestamp AT TIME ZONE 'UTC',$5,$6,$7,true,now())`,[id,costo.id,monto,fecha,`${tipo==='PAGO_FINAL'?'Pago final':tipo==='CUOTA'?'Cuota':'Adelanto'}: ${costo.concepto}`,tipo,tipo==='CUOTA'?2:null]);
          contexto.pagos.push({id,idCosto:costo.id,monto,tipo});
          const seguimiento=idDemo(m.idWeddingPlanner,`b4-seguimiento-${m.idMatrimonio}`,`${costo.id}:${parte}`);
          await cliente.query("INSERT INTO public.pr_seguimiento_pago (id_seguimiento_pago,id_pago,tipo,detalle,activo,updated_at) VALUES ($1,$2,'REGISTRO',$3,true,now())",[seguimiento,id,'Pago registrado para el seguimiento financiero.']);contexto.seguimientos.push(seguimiento);
        }
        costo.pagado=montoTotal;
        if(fraccion===1){costo.estado='PAGADO';await cliente.query("UPDATE public.pr_costo_proveedor SET estado='PAGADO',updated_at=now() WHERE id_costo=$1 AND id_presupuesto=$2",[costo.id,idPresupuesto]);}
      }
      const saldo=redondear(objetivo-costo.pagado);
      if(m.faseCodigo!=='INICIO'&&m.faseCodigo!=='CIERRE'&&saldo>0&&j<14){const fecha=fechaRelativa(hoy,j%3===0?-8:j%3===1?5:25);const id=idDemo(m.idWeddingPlanner,`b4-compromiso-${m.idMatrimonio}`,costo.id);const idActividad=idDemo(m.idWeddingPlanner,`b4-actividad-pago-${m.idProyecto}`,costo.id);const concepto=`Saldo de ${costo.concepto}`;await cliente.query(`INSERT INTO public.pr_compromiso_pago (id_compromiso,id_costo,monto_programado,fecha_vencimiento,concepto,activo,updated_at) VALUES ($1,$2,$3,$4::date::timestamp AT TIME ZONE 'UTC',$5,true,now())`,[id,costo.id,saldo,fecha,concepto]);await cliente.query(`INSERT INTO public.cr_actividad (id_actividad,id_proyecto,nombre,categoria,descripcion,fecha_inicio,fecha_fin,prioridad,estado,id_usuario_responsable,orden,modificado_manualmente,activo,updated_at) VALUES ($1,$2,$3,'PRESUPUESTO',$4,$5::date::timestamp AT TIME ZONE 'UTC',$5::date::timestamp AT TIME ZONE 'UTC','MEDIA','PENDIENTE',$6,0,true,true,now())`,[idActividad,m.idProyecto,`Pago: ${concepto}`,`Compromiso de pago ${id}.`,fecha,m.idWeddingPlanner]);const compromiso={id,idCosto:costo.id,idActividad,monto:saldo,fecha,vencido:fecha<hoy};contexto.compromisos.push(compromiso);contexto.actividadesPago.push(idActividad);contexto.alertas.vencimientos.push(compromiso);}
    }
    for(const c of contexto.categorias)c.comprometido=redondear(contexto.costos.filter((x)=>x.idCategoria===c.id).reduce((n,x)=>n+totalCosto(x.estimado,x.real),0));
    const totalComprometido=contexto.categorias.reduce((n,c)=>n+c.comprometido,0);
    const excedidas=m.faseCodigo==='MONITOREO_Y_CONTROL'?3:m.faseCodigo==='EJECUCION'?3:m.faseCodigo==='CIERRE'?2:0;
    const elegidas=contexto.categorias.filter(c=>c.codigo!=='CONTINGENCIA'&&c.comprometido>0).sort((a,b)=>b.comprometido-a.comprometido).slice(0,excedidas);
    const deficitTotal=excedidas?Math.min(elegidas.reduce((n,c)=>n+c.comprometido*.65,0),Math.max(excedidas*450,totalComprometido-contexto.presupuestoVigente+1200)):0;
    const baseExcedidas=elegidas.reduce((n,c)=>n+c.comprometido,0);
    for(const c of contexto.categorias)c.asignado=elegidas.includes(c)?redondear(Math.max(0,c.comprometido-deficitTotal*c.comprometido/baseExcedidas)):c.comprometido;
    const restante=Math.max(0,contexto.presupuestoVigente-contexto.categorias.reduce((n,c)=>n+c.asignado,0));
    const otras=contexto.categorias.filter(c=>!elegidas.includes(c));const baseOtras=otras.reduce((n,c)=>n+Math.max(c.comprometido,300),0);
    for(const c of otras)c.asignado=redondear(c.asignado+(baseOtras?restante*Math.max(c.comprometido,300)/baseOtras:0));
    const ajuste=redondear(contexto.presupuestoVigente-contexto.categorias.reduce((n,c)=>n+c.asignado,0));
    const receptora=otras.reduce((a,b)=>a.asignado-a.comprometido>=b.asignado-b.comprometido?a:b);
    if(receptora&&receptora.asignado+ajuste>=receptora.comprometido)receptora.asignado=redondear(receptora.asignado+ajuste);
    for(const c of contexto.categorias){await cliente.query('UPDATE public.pr_categoria_presupuesto SET monto_asignado=$1,updated_at=now() WHERE id_categoria_presupuesto=$2 AND id_presupuesto=$3',[c.asignado,c.id,idPresupuesto]);if(c.comprometido>c.asignado)contexto.alertas.sobrepresupuesto.push({idCategoria:c.id,asignado:c.asignado,comprometido:c.comprometido});}
    contexto.resumen.estimado=redondear(contexto.costos.reduce((n,c)=>n+c.estimado,0));contexto.resumen.real=redondear(contexto.costos.reduce((n,c)=>n+c.real,0));contexto.resumen.comprometido=redondear(contexto.costos.reduce((n,c)=>n+totalCosto(c.estimado,c.real),0));contexto.resumen.pagado=redondear(contexto.pagos.reduce((n,p)=>n+p.monto,0));contexto.resumen.saldo=redondear(Math.max(0,contexto.resumen.comprometido-contexto.resumen.pagado));contexto.resumen.disponible=redondear(contexto.presupuestoVigente-contexto.resumen.comprometido);contexto.alertas.desbalance=redondear(Math.max(0,-contexto.resumen.disponible));
  }
  return salida;
}
