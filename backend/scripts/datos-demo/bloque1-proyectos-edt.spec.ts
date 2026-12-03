import { strict as assert } from 'node:assert';
import { ClienteDemo } from './conexion';
import { generarBloque1, seleccionarArbol } from './bloque1-proyectos-edt';
import { idDemo } from './config';

type Resultado = { rows: Array<Record<string, any>>; rowCount: number | null };

class ClienteSimulado implements ClienteDemo {
  comandos: string[] = [];
  persona = 100;
  usuario = 200;
  falloEnMatrimonio = false;
  async connect() {}
  async end() {}
  async query(sql: string): Promise<Resultado> {
    this.comandos.push(sql);
    let rows: Array<Record<string, any>> = [];
    if (sql.includes('FROM public.au_usuario WHERE id_usuario')) rows = [{}];
    else if (sql.includes('FROM public.gp_fase_proyecto')) rows = ['BORRADOR','INICIO','PLANIFICACION','MONITOREO_Y_CONTROL','EJECUCION','CIERRE'].map((codigo, i) => ({ codigo, id_fase_proyecto: i + 1 }));
    else if (sql.includes('FROM public.gp_tipo_ceremonia')) rows = ['CIVIL','SIMBOLICO','RELIGIOSO','RELIGIOSO_CIVIL'].map((codigo, i) => ({ codigo, id_tipo_ceremonia: i + 1 }));
    else if (sql.includes('FROM public.pv_categoria_servicio')) rows = ['LOCAL','FOTOGRAFIA','CATERING','DECORACION','FLORES','CEREMONIA','CORO','VIDEO','INVITACIONES','DJ','TORTA','BAR','TRANSPORTE','MOBILIARIO','ORQUESTA','SEGURIDAD','ILUMINACION','SONIDO','RECUERDOS'].map((codigo, i) => ({ codigo, id_categoria_servicio: i + 1 }));
    else if (sql.includes('FROM public.in_ubigeo')) rows = ['150101','150104','150122','150131'].map((id_ubigeo) => ({ id_ubigeo }));
    else if (sql.includes('FROM public.gp_edt_plantilla WHERE')) rows = [{ id_edt_plantilla: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }];
    else if (sql.includes('FROM public.gp_edt_plantilla_elemento')) rows = [
      { id:'raiz', padre:null, origen:'origen-raiz', nombre:'Organización', descripcion:null, categoria:null, codigo:null, orden:1 },
      { id:'flores', padre:'raiz', origen:'origen-flores', nombre:'Flores', descripcion:null, categoria:1, codigo:'FLORES', orden:1 },
      { id:'bar', padre:'raiz', origen:'origen-bar', nombre:'Bar', descripcion:null, categoria:2, codigo:'BAR', orden:2 },
    ];
    else if (sql.includes('INSERT INTO public.in_persona_natural')) rows = [{ id_persona_natural: ++this.persona }];
    else if (sql.includes('INSERT INTO public.au_usuario')) rows = [{ id_usuario: ++this.usuario }];
    else if (sql.includes('INSERT INTO public.gp_matrimonio') && this.falloEnMatrimonio) throw new Error('Fallo simulado');
    return { rows, rowCount: rows.length };
  }
}

async function probar() {
  const arbol = [
    { id:'a', padre:null, origen:'a', nombre:'Raíz', descripcion:null, categoria:null, codigo:null, orden:1 },
    { id:'b', padre:'a', origen:'b', nombre:'Flores', descripcion:null, categoria:1, codigo:'FLORES', orden:1 },
    { id:'c', padre:'a', origen:'c', nombre:'Bar', descripcion:null, categoria:2, codigo:'BAR', orden:2 },
  ];
  assert.deepEqual(seleccionarArbol(arbol, ['FLORES']).map((n) => n.id), ['a','b']);
  assert.throws(() => seleccionarArbol([{ ...arbol[0], padre:'ausente' }], []), /padre ausente/);
  assert.throws(() => seleccionarArbol([{ ...arbol[0], padre:'a' }], []), /ciclo/);
  const cliente = new ClienteSimulado();
  const contextos = await generarBloque1(cliente, 7, new Date('2026-12-03T03:00:00Z'));
  assert.equal(contextos.length, 6);
  assert.equal(contextos[4].fechaMatrimonio, '2026-12-02');
  assert.equal(contextos[0].faseCodigo, 'BORRADOR');
  assert.equal(contextos[0].cantidadInvitados, null);
  assert.equal(contextos[4].idProyecto, idDemo(7, 'proyecto', 4));
  assert.equal(new Set(contextos.flatMap((c) => c.pareja.map((p) => p.idUsuario))).size, 12);
  assert.ok(contextos.every((c) => c.elementosEdt.some((e) => e.idElementoOrigen === null)));
  assert.ok(contextos.every((c) => c.elementosEdt.every((e) => !e.idPadre || c.elementosEdt.some((p) => p.id === e.idPadre))));
  assert.equal(cliente.comandos.at(-1), 'COMMIT');
  const fallido = new ClienteSimulado();
  fallido.falloEnMatrimonio = true;
  await assert.rejects(() => generarBloque1(fallido, 7), /Fallo simulado/);
  assert.equal(fallido.comandos.at(-1), 'ROLLBACK');
  console.log('Bloque 1: selección EDT, seis contextos y rollback simulados correctos.');
}

void probar().catch((error) => { console.error(error); process.exitCode = 1; });
