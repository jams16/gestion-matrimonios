import { ClienteDemo } from './conexion';
import { idDemo } from './config';
import { generarConTransaccionAbierta } from './integracion-demo';

/** Registros controlados en la transacción de test, posteriores al manifiesto. */
export async function crearAdicionalesPrueba(db:ClienteDemo,wp:number,c:Awaited<ReturnType<typeof generarConTransaccionAbierta>>) {
 const m=c.matrimonios[3],p=c.presupuestos[3],r=c.riesgos[3].riesgos[0],clave=(x:string)=>idDemo(wp,'test-registro-posterior',x);
 const persona=await db.query("INSERT INTO public.in_persona_natural (nombres,apellido_paterno,correo_electronico,es_activo,fecha_modificacion) VALUES ('Nadia','Prueba','fixture@example.invalid',true,now()) RETURNING id_persona_natural");
 const idPersona=Number(persona.rows[0].id_persona_natural),proveedor=clave('proveedor');
 await db.query("INSERT INTO public.pv_proveedor (id_proveedor,tipo_proveedor,nombre_comercial,activo,updated_at) VALUES ($1,'EMPRESA','Proveedor fixture',true,now())",[proveedor]);
 const actividad=clave('actividad'),relacion=clave('relacion'),invitado=clave('invitado'),mesa=clave('mesa'),riesgo=clave('riesgo'),incidencia=clave('incidencia'),costo=clave('costo'),pago=clave('pago'),notificacion=clave('notificacion');
 await db.query("INSERT INTO public.cr_actividad (id_actividad,id_proyecto,nombre,fecha_fin,estado,orden,activo,updated_at) VALUES ($1,$2,'Actividad fixture',now(),'PENDIENTE',1000,true,now())",[actividad,m.idProyecto]);
 await db.query("INSERT INTO public.pv_matrimonio_proveedor (id_matrimonio_proveedor,id_matrimonio,id_proveedor,estado_seleccion,activo,updated_at) VALUES ($1,$2,$3,'CONSIDERADO',true,now())",[relacion,m.idMatrimonio,proveedor]);
 await db.query("INSERT INTO public.pr_costo_proveedor (id_costo,id_presupuesto,id_categoria_presupuesto,concepto,monto_estimado,monto_real,estado,activo,updated_at) VALUES ($1,$2,$3,'Costo fixture',100,100,'CONTRATADO',true,now())",[costo,p.idPresupuesto,p.categorias[0].id]);
 await db.query("INSERT INTO public.pr_pago (id_pago,id_costo,monto,fecha_pago,concepto,tipo,activo,updated_at) VALUES ($1,$2,50,now(),'Pago fixture','CUOTA',true,now())",[pago,costo]);
 await db.query("INSERT INTO public.iv_invitado (id_invitado,id_matrimonio,id_persona_natural,lado_relacion,es_titular,cantidad_pases,activo,updated_at) VALUES ($1,$2,$3,'AMBOS',true,1,true,now())",[invitado,m.idMatrimonio,idPersona]);
 await db.query("INSERT INTO public.iv_rsvp (id_rsvp,id_invitado,estado_rsvp,updated_at) VALUES ($1,$2,'CONFIRMADO',now())",[clave('rsvp'),invitado]);
 await db.query("INSERT INTO public.iv_mesa (id_mesa,id_matrimonio,nombre,capacidad,activo,updated_at) VALUES ($1,$2,'Mesa fixture',8,true,now())",[mesa,m.idMatrimonio]);
 await db.query('INSERT INTO public.iv_mesa_invitado (id_mesa_invitado,id_mesa,id_invitado,activo,updated_at) VALUES ($1,$2,$3,true,now())',[clave('asignacion'),mesa,invitado]);
 await db.query("INSERT INTO public.rg_riesgo (id_riesgo,id_proyecto,id_matrimonio,id_categoria_riesgo,nombre,probabilidad,impacto,severidad,estado,activo,updated_at) VALUES ($1,$2,$3,$4,'Riesgo fixture',1,1,'BAJO','IDENTIFICADO',true,now())",[riesgo,m.idProyecto,m.idMatrimonio,r.idCategoria]);
 await db.query('INSERT INTO public.rg_incidencia (id_incidencia,id_riesgo,descripcion,critica,atendida,updated_at) VALUES ($1,$2,$3,false,false,now())',[incidencia,riesgo,'Incidencia fixture']);
 await db.query("INSERT INTO public.nt_notificacion (id_notificacion,id_usuario_destino,id_proyecto,tipo,titulo,mensaje,activo,enviada_push,updated_at) VALUES ($1,$2,$3,'RIESGO','Fixture','Fixture',true,false,now())",[notificacion,wp,m.idProyecto]);
 return {idPersona,proveedor,esperados:{cr_actividad:actividad,pv_matrimonio_proveedor:relacion,pr_costo_proveedor:costo,pr_pago:pago,iv_invitado:invitado,iv_mesa:mesa,rg_riesgo:riesgo,rg_incidencia:incidencia,nt_notificacion:notificacion}};
}
