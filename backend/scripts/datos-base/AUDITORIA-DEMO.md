# Auditoría preliminar para los datos de demostración

Esta auditoría no crea datos y no sustituye a los scripts de generación,
verificación o limpieza solicitados. La base de datos principal no se consultó
ni se modificó durante esta revisión.

## Estructuras y reglas identificadas

- La fase del matrimonio se determina mediante `gp_proyecto.id_fase_proyecto`.
  Los códigos de datos base son `BORRADOR`, `INICIO`, `PLANIFICACION`,
  `MONITOREO_Y_CONTROL`, `EJECUCION` y `CIERRE`. El campo `estado` es distinto
  de la fase.
- La EDT del matrimonio es una instancia de `gp_edt_matrimonio` y
  `gp_edt_matrimonio_elemento`; las relaciones jerárquicas requieren reconstruir
  los identificadores de los padres, sin alterar la plantilla global.
- Las actividades, checklists, hitos y dependencias utilizan tablas `cr_*`
  independientes. Las asociaciones de hitos y actividades están en
  `cr_hito_actividad`. Las relaciones de dependencia no deben tener ciclos.
- El presupuesto usa categorías por presupuesto; los costos, pagos y
  compromisos se guardan por separado. El resumen del backend calcula los
  montos comprometidos y pagados a partir de esos registros.
- En invitados, los acompañantes son registros de `iv_invitado` vinculados a
  un titular. RSVP, historial y asignación de mesas tienen tablas propias.
  Las mesas no pueden exceder su capacidad y una persona no debe ocupar dos
  mesas del mismo matrimonio.
- Un proveedor global puede estar asociado a varios matrimonios. Favorito,
  prioridad y selección pertenecen a `pv_matrimonio_proveedor`; los costos se
  vinculan a esa relación y a un servicio. Su limpieza debe conservar al
  proveedor si adquirió referencias ajenas a la demostración.
- Las incidencias, activaciones y costos de riesgo requieren conservar sus
  relaciones con el riesgo y con los costos presupuestarios correspondientes.
  El modelo actual de `rg_plan_contingencia` incluye alternativas A/B/C; la
  separación solicitada anteriormente entre contingencia y respuesta sigue
  pendiente y no debe fingirse en los datos.
- Las notificaciones tienen una cabecera y tablas específicas por módulo;
  deben corresponder a situaciones reales, no a condiciones ficticias.

## Seguridad necesaria para una implementación posterior

La generación y limpieza requieren una transacción, validación del usuario WP,
identificación reproducible de registros propios y verificación de referencias
externas antes de eliminar. Un error o una dependencia ajena debe provocar la
conservación de los registros afectados. No se debe utilizar `TRUNCATE`,
reiniciar secuencias ni alterar catálogos, usuarios o plantillas existentes.

Antes de ejecutar pruebas con escritura se debe comprobar explícitamente que
la conexión apunta a `gestion_matrimonios_test`. La generación definitiva debe
quedar sujeta a una ejecución manual independiente del arranque y de la
restauración de datos base.
