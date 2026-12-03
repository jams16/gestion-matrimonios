import { strict as assert } from 'node:assert';
import { evaluarRiesgo } from './bloque6-riesgos';
assert.equal(evaluarRiesgo(1,1).severidad,'BAJO');
assert.equal(evaluarRiesgo(1,3).severidad,'MEDIO');
assert.equal(evaluarRiesgo(2,4).severidad,'ALTO');
assert.equal(evaluarRiesgo(5,5).severidad,'ALTO');
assert.throws(()=>evaluarRiesgo(0,1));
assert.throws(()=>evaluarRiesgo(1,6));
console.log('Bloque 6: límites y cálculo de severidad verificados.');
