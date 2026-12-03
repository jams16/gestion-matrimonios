import { ClienteDemo } from './conexion';
import { crearProyectosYEdt } from './bloque1-proyectos-edt';
import { crearCronogramasDemo } from './bloque2-cronograma-timing';
import { crearProveedoresDemo } from './bloque3-proveedores';
import { crearPresupuestosDemo } from './bloque4-presupuesto';
import { crearInvitadosDemo } from './bloque5-invitados';
import { crearRiesgosDemo } from './bloque6-riesgos';
import { crearNotificacionesDemo } from './bloque7-notificaciones';

export async function generarConTransaccionAbierta(db:ClienteDemo,idWp:number,ahora=new Date()) {
  const matrimonios=await crearProyectosYEdt(db,idWp,ahora);
  const cronogramas=await crearCronogramasDemo(db,matrimonios,ahora);
  const proveedores=await crearProveedoresDemo(db,matrimonios,cronogramas);
  const presupuestos=await crearPresupuestosDemo(db,matrimonios,cronogramas,proveedores,ahora);
  const invitados=await crearInvitadosDemo(db,matrimonios,cronogramas,proveedores,presupuestos,ahora);
  const riesgos=await crearRiesgosDemo(db,matrimonios,cronogramas,proveedores,presupuestos,invitados,ahora);
  const notificaciones=await crearNotificacionesDemo(db,matrimonios,cronogramas,proveedores,presupuestos,invitados,riesgos,ahora);
  return {matrimonios,cronogramas,proveedores,presupuestos,invitados,riesgos,notificaciones};
}

export async function revisarCatalogosInvitados(db:ClienteDemo) {
  const r=await db.query('SELECT (SELECT count(*)::int FROM public.iv_categoria_relacion WHERE activo) categorias,(SELECT count(*)::int FROM public.iv_requerimiento_alimentario WHERE activo) requerimientos');
  const {categorias,requerimientos}=r.rows[0];
  console.log(`Catálogos de invitados: ${categorias} categorías de relación y ${requerimientos} requerimientos alimentarios activos.`);
  if(!categorias)console.log('Aviso: no se podrá demostrar el filtro por categoría de relación.');
  if(!requerimientos)console.log('Aviso: las preferencias alimentarias se registrarán únicamente en observaciones.');
}

export async function verificarCatalogosRequeridos(db:ClienteDemo) {
  const r=await db.query(`SELECT (SELECT count(*)::int FROM public.gp_edt_plantilla WHERE tipo='GLOBAL' AND activo) edt,
    (SELECT count(*)::int FROM public.cr_plantilla_actividad WHERE activo) actividades,
    (SELECT count(*)::int FROM public.cr_plantilla_hito WHERE activo) hitos,
    (SELECT count(*)::int FROM public.cr_plantilla_timing WHERE activo) timing,
    (SELECT count(*)::int FROM public.rg_plantilla_riesgo WHERE activo) riesgos`);
  const c=r.rows[0];if(c.edt!==1||!c.actividades||!c.hitos||!c.timing||!c.riesgos)throw new Error('Faltan plantillas activas necesarias; revisa datos-base:restaurar antes de generar.');
  console.log(`Plantillas disponibles: EDT ${c.edt}, actividades ${c.actividades}, hitos ${c.hitos}, timing ${c.timing}, riesgos ${c.riesgos}.`);
}
