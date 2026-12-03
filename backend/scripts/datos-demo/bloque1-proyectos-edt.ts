import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { ClienteDemo, enTransaccion, validarWeddingPlanner } from './conexion';
import { hoyLima, idDemo, matrimoniosDemo } from './config';

export interface ElementoEdtDemo {
  id: string;
  idPadre: string | null;
  idElementoOrigen: string | null;
  idCategoriaServicio: number | null;
  codigoCategoria: string | null;
  nombre: string;
  orden: number;
}

export interface MatrimonioDemoContexto {
  faseCodigo: string;
  idFaseProyecto: number;
  idProyecto: string;
  idMatrimonio: string;
  idWeddingPlanner: number;
  pareja: Array<{ idUsuario: number; idPersonaNatural: number; nombre: string }>;
  responsables: number[];
  colaboradores: number[];
  idTipoCeremonia: number | null;
  codigoTipoCeremonia: string | null;
  fechaMatrimonio: string;
  presupuestoInicial: number;
  cantidadInvitados: number | null;
  idUbigeo: string | null;
  alcance: string[];
  idEdt: string;
  idPlantillaEdt: string;
  elementosEdt: ElementoEdtDemo[];
}

type NodoPlantilla = {
  id: string; padre: string | null; origen: string; nombre: string;
  descripcion: string | null; categoria: number | null; codigo: string | null; orden: number;
};

const perfiles = [
  { ceremonia: 'CIVIL', ubigeo: '150101', invitados: 60, alcance: ['LOCAL', 'FOTOGRAFIA'], estilo: 'Ceremonia íntima con flores blancas y detalles verdes.', personalizado: 'Revisión preliminar de la celebración íntima' },
  { ceremonia: 'SIMBOLICO', ubigeo: '150104', invitados: 90, alcance: ['LOCAL','CATERING','FOTOGRAFIA','DECORACION','FLORES'], estilo: 'Celebración simbólica en jardín con tonos marfil y lavanda.', personalizado: 'Ceremonia de intercambio de votos personalizados' },
  { ceremonia: 'RELIGIOSO', ubigeo: '150122', invitados: 120, alcance: ['CEREMONIA','CORO','LOCAL','CATERING','FOTOGRAFIA','VIDEO','FLORES','DECORACION','INVITACIONES','DJ'], estilo: 'Ceremonia religiosa y recepción clásica con detalles botánicos.', personalizado: 'Coordinación de lecturas y música de la ceremonia' },
  { ceremonia: 'RELIGIOSO_CIVIL', ubigeo: '150131', invitados: 150, alcance: ['CEREMONIA','CORO','LOCAL','CATERING','FOTOGRAFIA','VIDEO','FLORES','DECORACION','DJ','TORTA','BAR','TRANSPORTE','INVITACIONES','MOBILIARIO'], estilo: 'Celebración familiar con ceremonia religiosa, recepción elegante y cena.', personalizado: 'Coordinación de traslado entre ceremonia y recepción' },
  { ceremonia: 'CIVIL', ubigeo: '150104', invitados: 180, alcance: ['LOCAL','CATERING','FOTOGRAFIA','VIDEO','FLORES','DECORACION','DJ','ORQUESTA','TORTA','BAR','TRANSPORTE','SEGURIDAD','ILUMINACION','SONIDO'], estilo: 'Ceremonia civil frente al mar y recepción con música en vivo.', personalizado: 'Plan de operación para ceremonia frente al mar' },
  { ceremonia: 'SIMBOLICO', ubigeo: '150101', invitados: 110, alcance: ['LOCAL','CATERING','FOTOGRAFIA','VIDEO','FLORES','DECORACION','DJ','TORTA','BAR','INVITACIONES','RECUERDOS'], estilo: 'Celebración simbólica urbana con cena y música en vivo.', personalizado: 'Entrega de recuerdos y balance posterior al evento' },
] as const;

function numeroDni(idWp: number, indice: number): string {
  const valor = createHash('sha256').update(`weddingapp-demo-dni:${idWp}:${indice}`).digest().readUInt32BE(0);
  return String(10000000 + (valor % 90000000));
}

function fechaCivil(dias: number, instante: Date): string {
  const fecha = new Date(`${hoyLima(instante)}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/** Selecciona categorías del alcance junto con todos sus ancestros. */
export function seleccionarArbol(nodos: NodoPlantilla[], alcance: readonly string[]): NodoPlantilla[] {
  const porId = new Map(nodos.map((n) => [n.id, n]));
  if (porId.size !== nodos.length) throw new Error('La plantilla EDT contiene identificadores repetidos.');
  const elegidos = new Set<string>();
  for (const nodo of nodos) {
    if (nodo.codigo && !alcance.includes(nodo.codigo)) continue;
    const visitados = new Set<string>();
    let actual: NodoPlantilla | undefined = nodo;
    while (actual) {
      if (visitados.has(actual.id)) throw new Error('La plantilla EDT contiene un ciclo.');
      visitados.add(actual.id);
      elegidos.add(actual.id);
      if (actual.padre && !porId.has(actual.padre)) throw new Error('La plantilla EDT contiene un padre ausente o inactivo.');
      actual = actual.padre ? porId.get(actual.padre) : undefined;
    }
  }
  return nodos.filter((n) => elegidos.has(n.id));
}

/** Llamar dentro de una transacción compartida; no inicia ni confirma transacciones. */
export async function crearProyectosYEdt(cliente: ClienteDemo, idWp: number, instante = new Date()): Promise<MatrimonioDemoContexto[]> {
  await validarWeddingPlanner(cliente, idWp);
  // Serializa dos intentos para el mismo propietario hasta terminar la transacción.
  await cliente.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`datos-demo-v1:${idWp}`]);
  const proyectos = matrimoniosDemo.map((_, i) => idDemo(idWp, 'proyecto', i));
  const existentes = await cliente.query('SELECT "idProyecto" FROM public.gp_proyecto WHERE "idProyecto" = ANY($1::uuid[])', [proyectos]);
  if (existentes.rows.length) throw new Error('Ya existe al menos un proyecto de este conjunto de demostración. No se modificó ningún registro.');

  const fases = await cliente.query('SELECT id_fase_proyecto, codigo FROM public.gp_fase_proyecto WHERE activo = true');
  const tipos = await cliente.query('SELECT id_tipo_ceremonia, codigo FROM public.gp_tipo_ceremonia WHERE activo = true');
  const categorias = await cliente.query('SELECT id_categoria_servicio, codigo FROM public.pv_categoria_servicio WHERE activo = true');
  const ubigeos = await cliente.query('SELECT id_ubigeo FROM public.in_ubigeo WHERE id_ubigeo = ANY($1::text[])', [perfiles.map((p) => p.ubigeo)]);
  const plantillas = await cliente.query("SELECT id_edt_plantilla FROM public.gp_edt_plantilla WHERE tipo = 'GLOBAL' AND activo = true");
  if (plantillas.rows.length !== 1) throw new Error('Se necesita exactamente una plantilla EDT global activa. Restaura los datos base.');
  const idPlantilla = String(plantillas.rows[0].id_edt_plantilla);
  const origen = await cliente.query(`SELECT pe.id_edt_plantilla_elemento AS id, pe.id_edt_plantilla_elemento_padre AS padre,
    e.id_edt_elemento AS origen, e.nombre, e.descripcion, e.id_categoria_servicio AS categoria,
    c.codigo, pe.orden FROM public.gp_edt_plantilla_elemento pe
    JOIN public.gp_edt_elemento e ON e.id_edt_elemento = pe.id_edt_elemento
    LEFT JOIN public.pv_categoria_servicio c ON c.id_categoria_servicio = e.id_categoria_servicio
    WHERE pe.id_edt_plantilla = $1 AND pe.activo = true AND e.activo = true ORDER BY pe.orden, pe.id_edt_plantilla_elemento`, [idPlantilla]);
  const nodos = origen.rows as NodoPlantilla[];
  if (!nodos.length) throw new Error('La plantilla EDT global no tiene elementos activos.');
  const fasePorCodigo = new Map(fases.rows.map((x) => [String(x.codigo), Number(x.id_fase_proyecto)]));
  const tipoPorCodigo = new Map(tipos.rows.map((x) => [String(x.codigo), Number(x.id_tipo_ceremonia)]));
  const categoriasDisponibles = new Set(categorias.rows.map((x) => String(x.codigo)));
  const ubigeosDisponibles = new Set(ubigeos.rows.map((x) => String(x.id_ubigeo)));
  for (let i = 0; i < matrimoniosDemo.length; i++) {
    if (!fasePorCodigo.has(matrimoniosDemo[i].fase) || !tipoPorCodigo.has(perfiles[i].ceremonia) || !ubigeosDisponibles.has(perfiles[i].ubigeo) || perfiles[i].alcance.some((c) => !categoriasDisponibles.has(c))) {
      throw new Error(`Faltan datos base activos para ${matrimoniosDemo[i].fase}; ejecuta la restauración de datos base antes de generar.`);
    }
  }
  const fechas = matrimoniosDemo.map((m) => fechaCivil(m.dias, instante));
  const conflictosFecha = await cliente.query(`SELECT m.fecha_matrimonio FROM public.gp_matrimonio m
    JOIN public.gp_proyecto p ON p."idProyecto" = m.id_proyecto
    WHERE p.id_pm = $1 AND p.estado = true AND m.estado IS DISTINCT FROM false
      AND (m.fecha_matrimonio AT TIME ZONE 'UTC')::date = ANY($2::date[])`, [idWp, fechas]);
  if (conflictosFecha.rows.length) throw new Error('El Wedding Planner ya tiene un matrimonio activo en una de las fechas propuestas.');

  const hashSinAcceso = await argon2.hash(randomBytes(48).toString('base64url'));
  const salida: MatrimonioDemoContexto[] = [];
  for (let i = 0; i < matrimoniosDemo.length; i++) {
    const demo = matrimoniosDemo[i]; const perfil = perfiles[i];
    const idProyecto = proyectos[i]; const idMatrimonio = idDemo(idWp, 'matrimonio', i);
    const idEdt = idDemo(idWp, 'edt', i);
    const pareja: MatrimonioDemoContexto['pareja'] = [];
    for (let j = 0; j < 2; j++) {
      const [nombres, ...apellidos] = demo.pareja[j].split(' ');
      const dni = numeroDni(idWp, i * 2 + j);
      const usuario = `demo.${idWp}.${i + 1}.${j + 1}@example.invalid`;
      const colision = await cliente.query('SELECT 1 FROM public.in_persona_natural WHERE dni = $1 OR correo_electronico = $2 UNION ALL SELECT 1 FROM public.au_usuario WHERE usuario = $2', [dni, usuario]);
      if (colision.rows.length) throw new Error(`La identidad reservada para ${demo.pareja[j]} ya existe; no se reutilizarán personas ajenas.`);
      const persona = await cliente.query(`INSERT INTO public.in_persona_natural (nombres, apellido_paterno, correo_electronico, dni, es_activo, fecha_modificacion)
        VALUES ($1,$2,$3,$4,true,now()) RETURNING id_persona_natural`, [nombres, apellidos.join(' '), usuario, dni]);
      const idPersona = Number(persona.rows[0].id_persona_natural);
      const cuenta = await cliente.query(`INSERT INTO public.au_usuario (id_persona_natural, usuario, tipo_usuario, contrasena_hash, correo_verificado, es_activo, ultimo_acceso, fecha_modificacion)
        VALUES ($1,$2,'OTROS',$3,true,true,now(),now()) RETURNING id_usuario`, [idPersona, usuario, hashSinAcceso]);
      pareja.push({ idUsuario: Number(cuenta.rows[0].id_usuario), idPersonaNatural: idPersona, nombre: demo.pareja[j] });
    }
    const idFase = fasePorCodigo.get(demo.fase)!;
    const esBorrador = demo.fase === 'BORRADOR';
    const alcance = [...perfil.alcance];
    const idTipo = tipoPorCodigo.get(perfil.ceremonia)!;
    const fechaInicio = fechaCivil(-[7, 30, 100, 220, 360, 450][i], instante);
    const fechaFin = demo.fase === 'CIERRE' ? fechaCivil(-10, instante) : null;
    await cliente.query(`INSERT INTO public.gp_proyecto ("idProyecto",nombre,id_pm,fecha_inicio,fecha_fin,presupuesto,moneda,objetivos,necesidades,supuestos,restricciones,alcance,id_fase_proyecto,estado)
      VALUES ($1,$2,$3,$11::date::timestamp AT TIME ZONE 'UTC',$12::date::timestamp AT TIME ZONE 'UTC',$4,'SOLES',$5,$6,$7,$8,$9,$10,true)`, [idProyecto, `Matrimonio de ${demo.pareja[0]} & ${demo.pareja[1]}`, idWp, demo.presupuesto, 'Celebrar una boda significativa y organizada;Mantener informada a la pareja', 'Coordinar proveedores y atención de invitados', 'Los proveedores seleccionados estarán disponibles en la fecha prevista', 'Respetar el presupuesto y los horarios acordados', alcance.join(';'), idFase, fechaInicio, fechaFin]);
    await cliente.query(`INSERT INTO public.gp_matrimonio (id_matrimonio,id_proyecto,id_novio1,id_novio2,fecha_matrimonio,cantidad_invitados,id_tipo_ceremonia,ciudad_ubicacion,ideas_moonboard,estado)
      VALUES ($1,$2,$3,$4,$5::date::timestamp AT TIME ZONE 'UTC',$6,$7,$8,$9,true)`, [idMatrimonio,idProyecto,pareja[0].idUsuario,pareja[1].idUsuario,fechas[i],esBorrador ? null : perfil.invitados,esBorrador ? null : idTipo,perfil.ubigeo,perfil.estilo]);
    await cliente.query(`INSERT INTO public.gp_edt_matrimonio (id_edt_matrimonio,id_matrimonio,id_plantilla_origen,nombre,estado,updated_at)
      VALUES ($1,$2,$3,$4,true,now())`, [idEdt,idMatrimonio,idPlantilla,`EDT de ${demo.pareja[0]} y ${demo.pareja[1]}`]);
    const seleccion = seleccionarArbol(nodos, alcance);
    const idPorOrigen = new Map(seleccion.map((n) => [n.id, idDemo(idWp, `edt-${i}`, n.id)]));
    const elementos: ElementoEdtDemo[] = [];
    // Se insertan sin padre y se reconstruyen las referencias cuando todos existen.
    for (const n of seleccion) {
      const id = idPorOrigen.get(n.id)!;
      await cliente.query(`INSERT INTO public.gp_edt_matrimonio_elemento (id_edt_matrimonio_elemento,id_edt_matrimonio,id_edt_elemento_origen,nombre,descripcion,id_categoria_servicio,orden,activo,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,true,now())`, [id,idEdt,n.origen,n.nombre,n.descripcion,n.categoria,n.orden]);
      elementos.push({ id, idPadre: n.padre ? idPorOrigen.get(n.padre)! : null, idElementoOrigen: n.origen, idCategoriaServicio: n.categoria, codigoCategoria: n.codigo, nombre: n.nombre, orden: n.orden });
    }
    for (const elemento of elementos) if (elemento.idPadre) await cliente.query('UPDATE public.gp_edt_matrimonio_elemento SET id_edt_matrimonio_elemento_padre = $1 WHERE id_edt_matrimonio_elemento = $2', [elemento.idPadre, elemento.id]);
    const raiz = elementos.find((e) => e.idPadre === null);
    if (!raiz) throw new Error('La EDT seleccionada no tiene un elemento raíz.');
    const personalizado: ElementoEdtDemo = { id: idDemo(idWp, `edt-personalizado-${i}`, 1), idPadre: raiz.id, idElementoOrigen: null, idCategoriaServicio: null, codigoCategoria: null, nombre: perfil.personalizado, orden: 100 };
    await cliente.query(`INSERT INTO public.gp_edt_matrimonio_elemento (id_edt_matrimonio_elemento,id_edt_matrimonio,id_edt_matrimonio_elemento_padre,nombre,descripcion,orden,activo,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,true,now())`, [personalizado.id,idEdt,raiz.id,personalizado.nombre,perfil.estilo,personalizado.orden]);
    elementos.push(personalizado);
    salida.push({ faseCodigo: demo.fase,idFaseProyecto:idFase,idProyecto,idMatrimonio,idWeddingPlanner:idWp,pareja,responsables:[idWp,...pareja.map((p)=>p.idUsuario)],colaboradores:[],idTipoCeremonia:esBorrador?null:idTipo,codigoTipoCeremonia:esBorrador?null:perfil.ceremonia,fechaMatrimonio:fechas[i],presupuestoInicial:demo.presupuesto,cantidadInvitados:esBorrador?null:perfil.invitados,idUbigeo:perfil.ubigeo,alcance,idEdt,idPlantillaEdt:idPlantilla,elementosEdt:elementos });
  }
  return salida;
}

/** Envoltura opcional para utilizar el bloque de forma independiente. */
export async function generarBloque1(cliente: ClienteDemo, idWp: number, instante = new Date()): Promise<MatrimonioDemoContexto[]> {
  return enTransaccion(cliente, () => crearProyectosYEdt(cliente, idWp, instante));
}
