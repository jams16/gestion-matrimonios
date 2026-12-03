import { strict as assert } from 'node:assert';
import { directorioBase, validarContextos } from './bloque3-proveedores';
import { MatrimonioDemoContexto } from './bloque1-proyectos-edt';
import { CronogramaDemoContexto } from './bloque2-cronograma-timing';

assert.equal(directorioBase.length, 16);
assert.equal(directorioBase.flatMap((c)=>c.nombres).length, 48);
assert.equal(new Set(directorioBase.flatMap((c)=>c.nombres)).size, 48);
assert.ok(directorioBase.every((c)=>c.precio>0 && c.nombres.length===3));
const matrimonios=Array.from({length:6},(_,i)=>({idMatrimonio:`m${i}`,idProyecto:`p${i}`,idWeddingPlanner:1}) as MatrimonioDemoContexto);
const cronogramas=matrimonios.map((m)=>({idMatrimonio:m.idMatrimonio,idProyecto:m.idProyecto}) as CronogramaDemoContexto);
validarContextos(matrimonios,cronogramas);
assert.throws(()=>validarContextos(matrimonios.slice(1),cronogramas),/seis matrimonios/i);
assert.throws(()=>validarContextos(matrimonios,cronogramas.slice(1)),/seis matrimonios/i);
assert.throws(()=>validarContextos(matrimonios,[...cronogramas.slice(0,5),{...cronogramas[5],idProyecto:'ajeno'}]),/no corresponden/);
console.log('Bloque 3: catálogo, unicidad y validación de contextos correctos.');
