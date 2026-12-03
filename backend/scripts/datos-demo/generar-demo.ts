import { leerConfiguracion } from './config';
import { conectar, validarWeddingPlanner } from './conexion';
import { generarConTransaccionAbierta, revisarCatalogosInvitados, verificarCatalogosRequeridos } from './integracion-demo';
import { crearManifiesto, identidadServidor, registrarInserciones } from './manifiesto-demo';
import { verificarIntegral } from './verificacion-integral';

async function main(){
 const args=process.argv.slice(2);const config=leerConfiguracion(args.filter(x=>x.startsWith('--wp=')||x.startsWith('--base=')));
 const extras=args.filter(x=>!x.startsWith('--wp=')&&!x.startsWith('--base='));if(extras.some(x=>x!=='--confirmar=GENERAR'&&x!=='--simular')||new Set(extras).size!==extras.length)throw new Error('Parámetros adicionales inválidos.');
 const persistir=extras.includes('--confirmar=GENERAR');if(persistir&&extras.includes('--simular'))throw new Error('No combine simulación y confirmación.');
 if(!persistir&&config.base!=='gestion_matrimonios_test')throw new Error('La simulación con escritura solo está permitida en gestion_matrimonios_test.');
 const db=await conectar(config);try{
  await validarWeddingPlanner(db,config.idWp);await revisarCatalogosInvitados(db);await verificarCatalogosRequeridos(db);const servidor=await identidadServidor(db);await db.query('BEGIN');
  try{const {cliente,registros}=await registrarInserciones(db);const resultado=await generarConTransaccionAbierta(cliente,config.idWp);const revision=await verificarIntegral(db,config.idWp);if(revision.errores.length)throw new Error(`Verificación fallida: ${revision.errores.join('; ')}`);for(const r of revision.resumen)console.log(JSON.stringify(r));
   if(persistir){await crearManifiesto(config.base,servidor,config.idWp,registros);await db.query('COMMIT');console.log(`Generación confirmada. Manifiesto: backend/.datos-demo/${config.base}-wp${config.idWp}.json`);}
   else{await db.query('ROLLBACK');console.log('Simulación completada y revertida.');}
   console.log(`Registros capturados: ${registros.length}; matrimonios: ${resultado.matrimonios.length}.`);
  }catch(e){await db.query('ROLLBACK');throw e;}
 }finally{await db.end();}
}
void main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
