import { strict as assert } from 'node:assert';
import { totalCosto } from './bloque4-presupuesto';
assert.equal(totalCosto(100,120),120);
assert.equal(totalCosto(100,0),100);
assert.equal(totalCosto(100,85),85);
console.log('Bloque 4: cálculo de monto objetivo verificado.');
