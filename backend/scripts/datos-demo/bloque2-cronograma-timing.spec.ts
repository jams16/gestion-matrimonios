import { strict as assert } from 'node:assert';
import { ordenarPorDependencias } from './bloque2-cronograma-timing';

const nodos = [{ id: 3 }, { id: 2 }, { id: 1 }, { id: 4 }];
const orden = ordenarPorDependencias(nodos, (n) => n.id, [
  { pre: 1, suc: 2 }, { pre: 2, suc: 3 }, { pre: 1, suc: 3 },
  { pre: 99, suc: 4 }, // Predecesor filtrado por ceremonia o alcance.
]);
assert.ok(orden.findIndex((n) => n.id === 1) < orden.findIndex((n) => n.id === 2));
assert.ok(orden.findIndex((n) => n.id === 2) < orden.findIndex((n) => n.id === 3));
assert.throws(() => ordenarPorDependencias(nodos, (n) => n.id, [{ pre: 1, suc: 2 }, { pre: 2, suc: 1 }]), /ciclo/);
assert.throws(() => ordenarPorDependencias(nodos, (n) => n.id, [{ pre: 1, suc: 1 }]), /ciclo/);
console.log('Bloque 2: orden topológico, filtros y ciclos verificados.');
