import { leerConfiguracion } from './config';
import { conectar, validarWeddingPlanner } from './conexion';
import { verificarIntegral } from './verificacion-integral';
import { revisarCatalogosInvitados } from './integracion-demo';
async function main(){const config=leerConfiguracion(process.argv.slice(2));const db=await conectar(config);try{await validarWeddingPlanner(db,config.idWp);await revisarCatalogosInvitados(db);await db.query('BEGIN READ ONLY');try{const r=await verificarIntegral(db,config.idWp);for(const x of r.resumen)console.log(JSON.stringify(x));if(r.errores.length)throw new Error(r.errores.join('; '));console.log('Verificación de integridad satisfactoria.');}finally{await db.query('ROLLBACK');}}finally{await db.end();}}
void main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
