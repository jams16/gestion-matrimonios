# Datos de demostración

Este conjunto crea seis proyectos de un Wedding Planner existente. No se ejecuta
durante el inicio del servidor ni durante `datos-base:restaurar`.

## Contenido y orden

Los bloques 0 a 7 implementan configuración y conexión; proyectos, parejas y
EDT; cronograma y timing; proveedores; presupuesto; invitados; riesgos; y
notificaciones internas, respectivamente. `integracion-demo.ts` los ejecuta
en ese orden y el bloque 8 añade generación, verificación y limpieza.

Las fechas se calculan desde la fecha civil de Lima. Los matrimonios son:
Andrea Salazar y Sebastián Rivas (borrador, +540 días); Lucía Paredes y Diego
Valdivia (inicio, +420); Valeria Cárdenas y Martín Torres (planificación, +270);
Camila Núñez y Gabriel Mendoza (monitoreo, +65); Mariana Flores y Joaquín
Cabrera (ejecución, hoy); y Paola Guerrero y Adrián Vega (cierre, −30).

## Antes de ejecutar

Ejecuta los comandos desde `backend`. La conexión usa `DATABASE_URL` del
entorno o del `.env` existente; su base debe coincidir **exactamente** con
`--base`. No compartas ni imprimas esa URL. Para utilizar la base de pruebas
configura temporalmente `DATABASE_URL` apuntando a `gestion_matrimonios_test`.
El usuario de PostgreSQL debe tener permisos para las consultas y escrituras
correspondientes. `--wp` es el ID numérico de un `PROJECT_MANAGER` activo.
En una sesión `psql` conectada a la base correspondiente puedes consultarlo:

```sql
SELECT id_usuario, usuario FROM public.au_usuario
WHERE tipo_usuario = 'PROJECT_MANAGER' AND es_activo = true ORDER BY id_usuario;
```

Se requieren los catálogos, plantillas y EDT global existentes. La comprobación
de categorías y requerimientos alimentarios informa si están vacíos, pero no
los modifica. El comando general existente `pnpm.cmd datos-base:restaurar` es
una operación independiente y opcional; no se ejecuta desde estos scripts y
no se garantiza que rellene esos dos catálogos de invitados.

Sustituye `ID_WP` por el número identificado:

```powershell
pnpm.cmd datos-demo:generar --wp=ID_WP --base=gestion_matrimonios_test --simular
pnpm.cmd datos-demo:probar --wp=ID_WP --base=gestion_matrimonios_test
pnpm.cmd datos-demo:generar --wp=ID_WP --base=gestion_matrimonios --confirmar=GENERAR
pnpm.cmd datos-demo:verificar --wp=ID_WP --base=gestion_matrimonios
pnpm.cmd datos-demo:limpiar --wp=ID_WP --base=gestion_matrimonios --simular
pnpm.cmd datos-demo:limpiar --wp=ID_WP --base=gestion_matrimonios --confirmar=ELIMINAR
```

Los dos primeros requieren una conexión configurada a la base de pruebas.
Los cuatro restantes requieren una conexión configurada a la base principal.
La simulación nunca confirma escrituras y está restringida a la base de pruebas.
La generación definitiva y la limpieza exigen sus respectivas confirmaciones.

## Transacciones, manifiesto y recuperación

La generación usa una conexión y transacción; ejecuta verificaciones antes del
commit. Se rechazan proyectos demo o proveedores demo ya existentes. El archivo
`.datos-demo/<base>-wp<ID>.json`, relativo a `backend`, se escribe con creación
exclusiva antes del commit y guarda únicamente claves primarias creadas, identidad
de servidor/base/usuario y una suma de comprobación. Se escribe primero un
temporal, se sincroniza su contenido y se publica mediante un enlace exclusivo;
si no se puede publicar, no se confirma la transacción. No incluye contraseñas,
URLs ni tokens. No lo borres mientras existan los datos. La suma detecta cambios
accidentales; no es una firma de seguridad contra manipulación deliberada.

Si el proceso se interrumpe, ejecuta primero la verificación de solo lectura.
Puede quedar un manifiesto preparado aunque la transacción no se haya confirmado;
si no existen datos, conserva o mueve ese archivo después de verificarlo. Un
archivo temporal `.tmp` aislado antes de la publicación no demuestra que se
haya confirmado la transacción. Si existen los seis proyectos y el manifiesto
publicado es válido, la inspección de limpieza puede utilizarlo. Si el
manifiesto se pierde o no coincide con el servidor, la limpieza se niega a actuar:
no reconstruyas una lista de borrado por nombres; solicita una revisión manual.
Las pruebas simulan excepciones inmediatamente antes y después del commit; no
simulan un corte físico de energía ni garantizan durabilidad del directorio en
todos los sistemas de archivos.

La limpieza identifica además registros operativos nuevos de EDT, cronograma,
relaciones de proveedores, presupuesto, invitados, riesgos y notificaciones si
su pertenencia a los seis matrimonios se comprueba mediante claves foráneas.
Comprueba también que sus otras relaciones de ámbito no apunten a proyectos
ajenos; bloquea las tablas hijas durante la transacción y cancela **toda** la
operación si encuentra referencias externas o ambiguas. Las personas, usuarios,
proveedores y servicios globales agregados después no se consideran propiedad
del conjunto y se conservan. Un servicio nuevo asociado a un proveedor original
demo puede bloquear la limpieza hasta su revisión manual. Estas comprobaciones
dependen de las claves foráneas del esquema, no de referencias en texto libre.
No elimina catálogos ni reinicia secuencias.
El manifiesto se conserva después de una limpieza exitosa: muévelo a un lugar
seguro antes de volver a generar. La inspección con `--simular` no elimina datos.

## Seguridad y limitaciones

No se invocan servicios de correo, push ni mensajería. Las notificaciones son
internas, sin programación y con `enviada_push = false`. No se encontró un
despachador automático en el código actual; si se añade uno, tendrá que excluir
los datos demo, pues el modelo no posee un campo que garantice esa exclusión.

Los pases de titulares incluyen al titular. Los acompañantes son personas
independientes; los pases usados equivalen a las personas registradas. El
resumen actual del backend suma además `cantidad_pases` de los acompañantes,
por lo que ese indicador puede superar los pases asignados a titulares.

El sistema no ofrece historial presupuestario ni de reevaluación de riesgos,
estado separado de riesgo mitigado o medida seleccionada, relación directa
actividad-riesgo ni pago-compromiso, ni estado de compromiso pagado. Las
alternativas A/B/C y contingencias comparten tabla. Los colaboradores no tienen
asignación operativa propia en este generador; tampoco se registra una relación
directa proveedor-actividad ni EDT-actividad personalizada, ni fecha propia de
cumplimiento del hito. La selección de proveedor no es independiente por
servicio. El encabezado Flutter consulta solo alertas de presupuesto. No se
fingen alertas de invitados, proveedores o vencimientos sin generador propio.

`verificar-demo.ts` comprueba propiedad y fases, existencia de EDT, algunos
indicadores y reglas de pases, mesas, confirmaciones, pagos, severidad, alertas,
dependencias y ciclos. También revisa cruces de proyecto en hitos, actividades,
timing, reservas, costos, riesgos e incidencias y notificaciones, categorías de
presupuesto, titularidad de servicios, cantidad RSVP y plantilla de mitigación.
No puede verificar historial de reevaluaciones, cumplimiento de hitos, pago de
compromisos ni relación directa actividad-riesgo porque el modelo no los guarda.
No sustituye una auditoría de cada campo ni detecta vínculos en texto libre.
La limpieza aplica su propia revisión de referencias externas antes de eliminar.
La verificación también compara las fases y fechas relativas originales; si se
modifican deliberadamente durante la demostración, puede informar diferencias
que no representan corrupción. La limpieza valida la propiedad del conjunto y
examina sus referencias aun cuando existan otras advertencias de verificación.

La aplicación sí tiene acciones manuales de envío de invitaciones por correo.
No las utilices durante los videos con destinatarios reales sin autorización;
la generación de datos no invoca esas acciones. Los correos demo usan dominios
reservados. Una instalación externa, tarea del sistema o despachador futuro no
puede descartarse únicamente inspeccionando este repositorio.
