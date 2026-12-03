import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { ClienteDemo } from './conexion';
import { idDemo, matrimoniosDemo } from './config';

export interface RegistroDemo { tabla:string; clave:Record<string,string> }
export interface ManifiestoDemo { version:1; base:string; servidor:string; wp:number; fecha:string; registros:RegistroDemo[]; checksum:string }
const ruta=(base:string,wp:number)=>join(process.cwd(),'.datos-demo',`${base}-wp${wp}.json`);
const firma=(m:Omit<ManifiestoDemo,'checksum'>)=>createHash('sha256').update(JSON.stringify(m)).digest('hex');
export async function identidadServidor(db:ClienteDemo):Promise<string>{const r=await db.query("SELECT COALESCE(inet_server_addr()::text,'local')||':'||inet_server_port()::text AS servidor");return String(r.rows[0].servidor);}
export async function crearManifiesto(base:string,servidor:string,wp:number,registros:RegistroDemo[]) {
  if(!/^[a-zA-Z0-9_]+$/.test(base))throw new Error('Nombre de base inválido para el manifiesto.');
  const datos:Omit<ManifiestoDemo,'checksum'>={version:1,base,servidor,wp,fecha:new Date().toISOString(),registros};const m={...datos,checksum:firma(datos)};
  await mkdir(join(process.cwd(),'.datos-demo'),{recursive:true});
  // Primero sincronizar un archivo completo; el enlace exclusivo publica el
  // manifiesto atómicamente antes de autorizar COMMIT, sin sobrescribir otro.
  const destino=ruta(base,wp),temporal=`${destino}.${randomUUID()}.tmp`;
  const archivo=await open(temporal,'wx',0o600);
  try { await archivo.writeFile(JSON.stringify(m,null,2),'utf8');await archivo.sync(); }
  finally { await archivo.close(); }
  try { await link(temporal,destino); }
  finally { await unlink(temporal).catch(()=>undefined); }
  return m;
}
export async function leerManifiesto(base:string,servidor:string,wp:number):Promise<ManifiestoDemo>{
  const m=JSON.parse(await readFile(ruta(base,wp),'utf8')) as ManifiestoDemo;const {checksum,...datos}=m;
  if(m.version!==1||m.base!==base||m.servidor!==servidor||m.wp!==wp||firma(datos)!==checksum||!Array.isArray(m.registros))throw new Error('Manifiesto inválido o de otro servidor/base/usuario.');
  const proyectos=m.registros.filter(r=>r.tabla==='gp_proyecto').map(r=>r.clave.idProyecto).sort();const esperados=matrimoniosDemo.map((_,i)=>idDemo(wp,'proyecto',i)).sort();
  if(JSON.stringify(proyectos)!==JSON.stringify(esperados))throw new Error('El manifiesto no contiene exactamente los seis proyectos demo esperados.');
  return m;
}
export async function registrarInserciones(db:ClienteDemo):Promise<{cliente:ClienteDemo;registros:RegistroDemo[]}> {
  const pk=await db.query(`SELECT c.relname tabla,json_agg(a.attname ORDER BY k.orden) columnas FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_index i ON i.indrelid=c.oid AND i.indisprimary JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,orden) ON true JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum WHERE n.nspname='public' GROUP BY c.relname`);
  const columnas=new Map(pk.rows.map(r=>[String(r.tabla),r.columnas as string[]]));const registros:RegistroDemo[]=[];
  const cliente:ClienteDemo={connect:()=>db.connect(),end:()=>db.end(),query:async(sql,valores)=>{
    const match=/^\s*INSERT\s+INTO\s+public\.([a-z_][a-z_0-9]*)\s*\(/i.exec(sql);
    if(!match)return db.query(sql,valores);
    const tabla=match[1];const claves=columnas.get(tabla);if(!claves?.length)throw new Error(`La tabla ${tabla} no tiene clave primaria identificable.`);
    if(/\bON\s+CONFLICT\b/i.test(sql))throw new Error('No se permite reutilizar registros durante la generación.');
    const consulta=/\bRETURNING\b/i.test(sql)?sql.replace(/\bRETURNING\b[\s\S]*$/i,'RETURNING *'):`${sql.replace(/;\s*$/,'')} RETURNING *`;
    const r=await db.query(consulta,valores);for(const fila of r.rows){const clave:Record<string,string>={};for(const col of claves){if(fila[col]===undefined||fila[col]===null)throw new Error(`Falta la clave ${tabla}.${col}.`);clave[col]=String(fila[col]);}registros.push({tabla,clave});}return r;
  }};return {cliente,registros};
}
