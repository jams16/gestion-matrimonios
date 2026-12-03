import { strict as assert } from 'node:assert';
import { estadoPara } from './bloque5-invitados';

for (let i=0;i<100;i++) assert.equal(estadoPara('INICIO',i),'PENDIENTE');
for (const fase of ['PLANIFICACION','MONITOREO_Y_CONTROL','EJECUCION','CIERRE']) {
  const estados=Array.from({length:100},(_,i)=>estadoPara(fase,i));
  assert(estados.includes('CONFIRMADO'));
  assert(estados.includes('PENDIENTE'));
  assert(estados.includes('NO_ASISTE'));
}
console.log('Bloque 5: distribución de RSVP verificada.');
