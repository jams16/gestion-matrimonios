import { strict as assert } from 'node:assert';
import { access, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { conectar } from './conexion';
import { idDemo, leerConfiguracion, matrimoniosDemo } from './config';
import { generarConTransaccionAbierta } from './integracion-demo';
import { crearManifiesto, identidadServidor, leerManifiesto, registrarInserciones } from './manifiesto-demo';
import { contarRegistrosRestantes, eliminarRegistrosDemo, inspeccionarLimpieza } from './limpieza-integral';

async function main(){
 const c=leerConfiguracion(process.argv.slice(2));if(c.base!=='gestion_matrimonios_test')throw new Error('Solo se permite la base de pruebas.');
 const archivo=join(process.cwd(),'.datos-demo',`${c.base}-wp${c.idWp}.json`);
 let existe=true;try{await access(archivo);}catch{existe=false;}if(existe)throw new Error('Ya existe un manifiesto: prueba cancelada para no sobrescribirlo.');
 const db=await conectar(c),ids=matrimoniosDemo.map((_,i)=>idDemo(c.idWp,'proyecto',i));let propio=false,commit=false;
 try{
  assert.equal((await db.query('SELECT current_database() base')).rows[0].base,'gestion_matrimonios_test');
  assert.equal((await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids])).rows.length,0);
  const servidor=await identidadServidor(db);
  await db.query('BEGIN');
  try{const {cliente,registros}=await registrarInserciones(db);await generarConTransaccionAbierta(cliente,c.idWp);await crearManifiesto(c.base,servidor,c.idWp,registros);propio=true;throw new Error('FALLO_ANTES_COMMIT');}
  catch(e){await db.query('ROLLBACK');assert(e instanceof Error&&e.message==='FALLO_ANTES_COMMIT');}
  assert((await leerManifiesto(c.base,servidor,c.idWp)).registros.length>0);assert.equal((await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids])).rows.length,0);console.log('Antes del commit: manifiesto íntegro; transacción revertida.');
  await unlink(archivo);propio=false;
  await db.query('BEGIN');
  try{const {cliente,registros}=await registrarInserciones(db);await generarConTransaccionAbierta(cliente,c.idWp);await crearManifiesto(c.base,servidor,c.idWp,registros);propio=true;await db.query('COMMIT');commit=true;throw new Error('FALLO_DESPUES_COMMIT');}
  catch(e){assert(e instanceof Error&&e.message==='FALLO_DESPUES_COMMIT');}
  const m=await leerManifiesto(c.base,servidor,c.idWp);assert.equal((await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids])).rows.length,6);console.log('Después del commit: manifiesto íntegro y seis proyectos recuperables.');
  await db.query('BEGIN');try{const revision=await inspeccionarLimpieza(db,m);assert.deepEqual(revision.externas,[]);await eliminarRegistrosDemo(db,revision.registros);assert.equal(await contarRegistrosRestantes(db,revision.registros),0);await db.query('COMMIT');commit=false;}catch(e){await db.query('ROLLBACK');throw e;}
  assert.equal((await db.query('SELECT 1 FROM public.gp_proyecto WHERE "idProyecto"=ANY($1::uuid[])',[ids])).rows.length,0);await unlink(archivo);propio=false;console.log('Recuperación y limpieza de prueba comprobadas.');
 }finally{if(propio&&!commit){await unlink(archivo).catch(()=>undefined);}await db.end();}
}
void main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
