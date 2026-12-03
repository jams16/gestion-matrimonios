import { ClienteDemo } from './conexion';
import { ManifiestoDemo, RegistroDemo } from './manifiesto-demo';

const q=(identificador:string)=>{if(!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(identificador))throw new Error('Identificador de base de datos inválido.');return `"${identificador}"`;};
const objeto=(alias:string,claves:string[])=>`jsonb_build_object(${claves.map(k=>`'${k}',${alias}.${q(k)}::text`).join(',')})`;
// Solo entidades operativas con pertenencia comprobable por FK al proyecto o
// matrimonio. Nunca descubrir personas, cuentas, proveedores o servicios globales.
const operativas=new Set(['gp_edt_matrimonio','gp_edt_matrimonio_elemento','cr_actividad','cr_actividad_checklist','cr_dependencia','cr_hito','cr_hito_actividad','cr_timing','cr_timing_dependencia','pv_matrimonio_proveedor','pv_seguimiento_proveedor','pv_reserva_proveedor','pv_evaluacion_proveedor','pv_documento_proveedor','pv_interaccion_proveedor','pr_presupuesto','pr_categoria_presupuesto','pr_costo_proveedor','pr_pago','pr_documento_pago','pr_compromiso_pago','pr_seguimiento_pago','iv_invitado','iv_invitado_requerimiento_alimentario','iv_rsvp','iv_rsvp_historial','iv_mesa','iv_mesa_invitado','rg_riesgo','rg_mitigacion_riesgo','rg_plan_contingencia','rg_activacion_plan','rg_incidencia','rg_costo_riesgo','rg_documento_costo','nt_notificacion','nt_notificacion_cronograma','nt_notificacion_presupuesto','nt_notificacion_riesgo']);
const limites=new Set(['gp_proyecto','gp_matrimonio',...operativas]);

/** Requiere transacción; bloquea los hijos para impedir referencias nuevas durante la inspección y el borrado. */
export async function inspeccionarLimpieza(db:ClienteDemo,m:ManifiestoDemo):Promise<{registros:RegistroDemo[];externas:string[];adicionales:RegistroDemo[]}> {
 const tablas=new Map<string,RegistroDemo[]>();for(const r of m.registros){q(r.tabla);const grupo=tablas.get(r.tabla)??[];grupo.push(r);tablas.set(r.tabla,grupo);}
 const pk=await db.query(`SELECT c.relname tabla,json_agg(a.attname ORDER BY k.orden) columnas FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_index i ON i.indrelid=c.oid AND i.indisprimary JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,orden) ON true JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum WHERE n.nspname='public' GROUP BY c.relname`);
 const claves=new Map<string,string[]>(pk.rows.map(r=>[String(r.tabla),r.columnas]));
 for(const [tabla,registros] of tablas){const columnas=claves.get(tabla);if(!columnas?.length)throw new Error(`No hay clave primaria para ${tabla}.`);const esperadas=[...columnas].sort().join('|');const unicos=new Set<string>();for(const r of registros){if(Object.keys(r.clave).sort().join('|')!==esperadas)throw new Error(`Clave incorrecta en ${tabla}.`);const clave=JSON.stringify(r.clave);if(unicos.has(clave))throw new Error(`Clave duplicada en ${tabla}.`);unicos.add(clave);}}
 const referencias=await db.query(`SELECT padre.relname padre,hijo.relname hijo,nh.nspname esquema,json_agg(ap.attname ORDER BY k.orden) columnas_padre,json_agg(ah.attname ORDER BY k.orden) columnas_hijo FROM pg_constraint f JOIN pg_class padre ON padre.oid=f.confrelid JOIN pg_namespace np ON np.oid=padre.relnamespace JOIN pg_class hijo ON hijo.oid=f.conrelid JOIN pg_namespace nh ON nh.oid=hijo.relnamespace JOIN LATERAL unnest(f.confkey,f.conkey) WITH ORDINALITY k(p,h,orden) ON true JOIN pg_attribute ap ON ap.attrelid=padre.oid AND ap.attnum=k.p JOIN pg_attribute ah ON ah.attrelid=hijo.oid AND ah.attnum=k.h WHERE f.contype='f' AND np.nspname='public' GROUP BY f.oid,padre.relname,hijo.relname,nh.nspname`);
 // Bloquear también los hijos de entidades que podrían descubrirse después.
 const relevantes=referencias.rows.filter(r=>tablas.has(String(r.padre))||limites.has(String(r.padre)));
 const locks=[...new Set(relevantes.map(r=>`${q(String(r.esquema))}.${q(String(r.hijo))}`))].sort();
 for(const tabla of locks)await db.query(`LOCK TABLE ${tabla} IN SHARE ROW EXCLUSIVE MODE`);
 const externas:string[]=[];
 const adicionales:RegistroDemo[]=[];
 let cambio=true;
 while(cambio){cambio=false;
  for(const f of relevantes){const padre=String(f.padre),hijo=String(f.hijo);if(String(f.esquema)!=='public'||!limites.has(padre)||!operativas.has(hijo)||!tablas.has(padre))continue;
   const pkPadre=claves.get(padre),pkHijo=claves.get(hijo);if(!pkPadre||!pkHijo)throw new Error(`No es posible identificar la relación ${padre} → ${hijo}.`);
   const union=(f.columnas_padre as string[]).map((c,i)=>`p.${q(c)}=h.${q((f.columnas_hijo as string[])[i])}`).join(' AND ');
   const padres=JSON.stringify(tablas.get(padre)!.map(r=>r.clave)),hijos=JSON.stringify((tablas.get(hijo)??[]).map(r=>r.clave));
   const filas=await db.query(`SELECT ${objeto('h',pkHijo)} clave FROM public.${q(hijo)} h JOIN public.${q(padre)} p ON ${union} WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1::jsonb) x WHERE x=${objeto('p',pkPadre)}) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements($2::jsonb) x WHERE x=${objeto('h',pkHijo)})`,[padres,hijos]);
   for(const fila of filas.rows){const nuevo={tabla:hijo,clave:fila.clave as Record<string,string>};const grupo=tablas.get(hijo)??[];grupo.push(nuevo);tablas.set(hijo,grupo);adicionales.push(nuevo);cambio=true;}
  }
 }
 // Un registro operativo solo pertenece al conjunto si todos sus vínculos a
 // entidades de ámbito proyecto/matrimonio pertenecen también al conjunto.
 for(const f of relevantes){const padre=String(f.padre),hijo=String(f.hijo);if(String(f.esquema)!=='public'||!limites.has(padre)||!operativas.has(hijo)||!tablas.has(hijo))continue;
  const pkPadre=claves.get(padre),pkHijo=claves.get(hijo);if(!pkPadre||!pkHijo)throw new Error(`No es posible validar la relación ${padre} → ${hijo}.`);
  const union=(f.columnas_padre as string[]).map((c,i)=>`p.${q(c)}=h.${q((f.columnas_hijo as string[])[i])}`).join(' AND ');
  const filas=await db.query(`SELECT count(*)::int n FROM public.${q(hijo)} h JOIN public.${q(padre)} p ON ${union} WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1::jsonb) x WHERE x=${objeto('h',pkHijo)}) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements($2::jsonb) x WHERE x=${objeto('p',pkPadre)})`,[JSON.stringify(tablas.get(hijo)!.map(r=>r.clave)),JSON.stringify((tablas.get(padre)??[]).map(r=>r.clave))]);
  if(Number(filas.rows[0].n))externas.push(`${hijo} tiene ${filas.rows[0].n} vínculo(s) hacia ${padre} ajeno al conjunto`);
 }
 for(const f of relevantes){const padre=String(f.padre),hijo=String(f.hijo),esquema=String(f.esquema),colsPadre=f.columnas_padre as string[],colsHijo=f.columnas_hijo as string[],pkPadre=claves.get(padre),pkHijo=esquema==='public'?claves.get(hijo):undefined;if(!tablas.has(padre))continue;if(!pkPadre)throw new Error(`No se puede identificar ${padre}.`);
  const padres=JSON.stringify(tablas.get(padre)!.map(r=>r.clave)),hijos=JSON.stringify((tablas.get(hijo)??[]).map(r=>r.clave));
  const union=colsPadre.map((c,i)=>`p.${q(c)}=h.${q(colsHijo[i])}`).join(' AND ');
  const pertenece=pkHijo?`NOT EXISTS (SELECT 1 FROM jsonb_array_elements($2::jsonb) x WHERE x=${objeto('h',pkHijo)})`:'true';
  const r=await db.query(`SELECT count(*)::int n FROM ${q(esquema)}.${q(hijo)} h JOIN public.${q(padre)} p ON ${union} WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1::jsonb) x WHERE x=${objeto('p',pkPadre)}) AND ${pertenece}`,[padres,hijos]);
  if(Number(r.rows[0].n)>0)externas.push(`${esquema}.${hijo} → ${padre}: ${r.rows[0].n} referencia(s) ajena(s)`);
 }
 return {registros:[...m.registros,...adicionales],externas,adicionales};
}

export async function eliminarRegistrosDemo(db:ClienteDemo,registros:RegistroDemo[]):Promise<number>{
 let eliminados=0,pendientes=[...registros].reverse();
 while(pendientes.length){const bloqueados:RegistroDemo[]=[];let progreso=false;
  for(const r of pendientes){const columnas=Object.keys(r.clave),predicado=columnas.map((c,i)=>`${q(c)}=$${i+1}`).join(' AND ');await db.query('SAVEPOINT demo_borrado');
   try{const resultado=await db.query(`DELETE FROM public.${q(r.tabla)} WHERE ${predicado}`,columnas.map(c=>r.clave[c]));eliminados+=resultado.rowCount??0;progreso=true;await db.query('RELEASE SAVEPOINT demo_borrado');}
   catch(e){await db.query('ROLLBACK TO SAVEPOINT demo_borrado');await db.query('RELEASE SAVEPOINT demo_borrado');if((e as {code?:string}).code!=='23503')throw e;bloqueados.push(r);}
  }
  if(!progreso&&bloqueados.length)throw new Error(`No se pudo resolver el orden seguro de borrado: ${bloqueados.map(x=>x.tabla).slice(0,8).join(', ')}.`);
  pendientes=bloqueados;
 }
 return eliminados;
}
export async function contarRegistrosRestantes(db:ClienteDemo,registros:RegistroDemo[]):Promise<number>{
 const grupos=new Map<string,RegistroDemo[]>();for(const r of registros){const grupo=grupos.get(r.tabla)??[];grupo.push(r);grupos.set(r.tabla,grupo);}let total=0;
 for(const [tabla,items] of grupos){const campos=Object.keys(items[0].clave);const r=await db.query(`SELECT count(*)::int n FROM public.${q(tabla)} t WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1::jsonb) x WHERE x=${objeto('t',campos)})`,[JSON.stringify(items.map(i=>i.clave))]);total+=Number(r.rows[0].n);}return total;
}
