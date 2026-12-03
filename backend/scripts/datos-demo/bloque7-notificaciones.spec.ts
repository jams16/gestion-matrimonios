import { strict as assert } from 'node:assert';
import { AlertasCronogramaService, DIAS_ALERTA_CRONOGRAMA } from '../../src/modules/notificaciones/application/services/alertas-cronograma.service';
const servicio=new AlertasCronogramaService();const hoy=new Date('2026-12-03T12:00:00Z');
assert.equal(servicio.clasificar(new Date('2026-12-02T23:59:59Z'),hoy),'VENCIDA');
assert.equal(servicio.clasificar(new Date('2026-12-03T00:00:00Z'),hoy),'PROXIMA');
const fuera=new Date('2026-12-03T00:00:00Z');fuera.setUTCDate(fuera.getUTCDate()+Math.max(0,DIAS_ALERTA_CRONOGRAMA)+1);assert.equal(servicio.clasificar(fuera,hoy),null);
console.log('Bloque 7: regla real de vencimientos verificada.');
