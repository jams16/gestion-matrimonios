# Notificaciones de demostración

El Bloque 7 se ejecuta dentro de la transacción del llamador y no envía mensajes.
Inserta notificaciones internas con `enviada_push = false` y sin fecha programada;
no se atribuye un envío que no ocurrió. En el código actual revisado no existe
un proceso que consuma automáticamente ese indicador para despachar push. Si se
agrega un emisor en el futuro, deberá excluir explícitamente los datos demo;
el esquema actual no tiene un campo de exclusión de envíos.

El cronograma utiliza `AlertasCronogramaService`, sus umbrales configurados y la
fecha de referencia real. Los avisos financieros reproducen la deduplicación y
los importes del servicio de presupuesto, utilizando el contexto actualizado
por el Bloque 6. Las incidencias se vinculan a su registro real. Se generan
avisos de severidad alta e incidencias con el mismo tipo que usa el servicio de
riesgos; la activación también se describe en el aviso de incidencia.

No se crean alertas independientes de pagos próximos/vencidos: esos valores
existen en el enum, pero no se encontró un generador con umbral implementado.
Las actividades de pago sí pueden generar alertas normales de cronograma. No se
finge que se enviaron recordatorios a invitados ni se crean avisos de proveedor.
Las incidencias atendidas y las alertas del proyecto en cierre se clasifican
como históricas en el contexto devuelto; no existe una columna histórica propia.
Todas las fechas de generación son reales, no se retrofechan registros.

El encabezado Flutter actual consulta únicamente notificaciones de presupuesto.
El backend dispone de consulta separada de cronograma; las notificaciones de
riesgo no aparecen automáticamente en ese encabezado. Este bloque no cambia
la interfaz ni añade endpoints.

La deduplicación de cronograma incluye destinatario, proyecto, evento, entidad
y fecha exacta; la financiera incluye destinatario, proyecto, presupuesto,
evento y categoría, igual que los servicios actuales. Para riesgos se utiliza
destinatario, proyecto, evento, riesgo e incidencia. Si se encuentra una alerta
financiera equivalente con importes diferentes, se detiene la generación sin
modificarla. El contexto distingue los identificadores creados de los reutilizados.
