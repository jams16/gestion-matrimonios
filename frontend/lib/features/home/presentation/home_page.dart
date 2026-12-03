import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/theme/app_colors.dart';
import '../../../core/widgets/containers/app_card.dart';
import '../../cronograma/application/providers/cronograma_provider.dart';
import '../../invitados/application/invitados_provider.dart';
import '../../presupuesto/application/presupuesto_provider.dart';
import '../../proveedores/application/proveedores_provider.dart';
import '../../riesgos/application/riesgos_provider.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key, required this.idProyecto});
  final String? idProyecto;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final proyecto = idProyecto;
    if (proyecto == null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.favorite_border,
              color: AppColors.primary,
              size: 48,
            ),
            const SizedBox(height: 16),
            const Text('Selecciona un matrimonio para ver su resumen.'),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => context.go('/matrimonios'),
              child: const Text('Mis matrimonios'),
            ),
          ],
        ),
      );
    }
    final datos = ref.watch(cronogramaProvider(proyecto));
    return datos.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, _) => _ErrorModulo(
        onRetry: () => ref.invalidate(cronogramaProvider(proyecto)),
      ),
      data: (data) {
        final informacion = _map(data['matrimonio']);
        final matrimonio = _map(informacion['matrimonio']);
        final idMatrimonio = matrimonio['idMatrimonio']?.toString();
        final cronograma = _map(data['cronograma']);
        final actividades = _lista(cronograma['actividades']);
        final hitos = _lista(cronograma['hitos']);
        final completadas = actividades
            .where((a) => a['estado'] == 'COMPLETADA')
            .length;
        final pendientes = actividades
            .where((a) => a['estado'] == 'PENDIENTE')
            .length;
        final logrados = hitos
            .where(
              (h) => h['estado'] == 'COMPLETADO' || h['estado'] == 'COMPLETADA',
            )
            .length;
        return RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(cronogramaProvider(proyecto));
            ref.invalidate(riesgosProvider(proyecto));
            if (idMatrimonio != null) {
              ref.invalidate(invitadosResumenProvider(idMatrimonio));
              ref.invalidate(presupuestoResumenProvider(idMatrimonio));
              ref.invalidate(presupuestoCostosProvider(idMatrimonio));
              ref.invalidate(proveedoresMatrimonioProvider(idMatrimonio));
            }
            await ref.read(cronogramaProvider(proyecto).future);
          },
          child: LayoutBuilder(
            builder: (context, constraints) {
              final ancho = constraints.maxWidth;
              final columnas = ancho >= 1040
                  ? 3
                  : ancho >= 660
                  ? 2
                  : 1;
              final margen = ancho >= 660 ? 28.0 : 16.0;
              final anchoCard =
                  ((ancho - margen * 2 - (columnas - 1) * 16) / columnas).clamp(
                    0.0,
                    480.0,
                  );
              return ListView(
                padding: EdgeInsets.fromLTRB(margen, 20, margen, 32),
                children: [
                  Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 1472),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _BodaHero(
                            informacion: informacion,
                            matrimonio: matrimonio,
                            proyecto: _map(cronograma['proyecto']),
                          ),
                          const SizedBox(height: 28),
                          Text(
                            'Así va su boda',
                            style: Theme.of(context).textTheme.titleLarge
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 5),
                          const Text(
                            'Un vistazo a lo más importante de su planificación.',
                            style: TextStyle(color: AppColors.textSecondary),
                          ),
                          const SizedBox(height: 18),
                          Wrap(
                            spacing: 16,
                            runSpacing: 16,
                            children: [
                              SizedBox(
                                width: anchoCard,
                                child: _ModuloCard(
                                  titulo: 'Cronograma',
                                  subtitulo: 'Cada paso cuenta',
                                  icono: Icons.calendar_month_outlined,
                                  ruta: '/plan',
                                  contenido: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      _Progreso(
                                        valor: completadas,
                                        total: actividades.length,
                                        texto:
                                            '$completadas de ${actividades.length} actividades completadas',
                                      ),
                                      const SizedBox(height: 15),
                                      _Detalles(
                                        datos: [
                                          ('$pendientes', 'Pendientes'),
                                          (
                                            '$logrados/${hitos.length}',
                                            'Hitos logrados',
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              if (idMatrimonio != null) ...[
                                SizedBox(
                                  width: anchoCard,
                                  child: _ModuloCard(
                                    titulo: 'Presupuesto',
                                    subtitulo: 'Su tranquilidad financiera',
                                    icono:
                                        Icons.account_balance_wallet_outlined,
                                    ruta: '/presupuesto',
                                    contenido: _Presupuesto(
                                      idMatrimonio: idMatrimonio,
                                    ),
                                  ),
                                ),
                                SizedBox(
                                  width: anchoCard,
                                  child: _ModuloCard(
                                    titulo: 'Invitados',
                                    subtitulo: 'Las personas que los acompañan',
                                    icono: Icons.people_outline_rounded,
                                    ruta: '/gestion/invitados',
                                    contenido: _Invitados(
                                      idMatrimonio: idMatrimonio,
                                    ),
                                  ),
                                ),
                                SizedBox(
                                  width: anchoCard,
                                  child: _ModuloCard(
                                    titulo: 'Proveedores',
                                    subtitulo: 'El equipo de su celebración',
                                    icono: Icons.storefront_outlined,
                                    ruta: '/proveedores',
                                    contenido: _Proveedores(
                                      idMatrimonio: idMatrimonio,
                                    ),
                                  ),
                                ),
                              ],
                              SizedBox(
                                width: anchoCard,
                                child: _ModuloCard(
                                  titulo: 'Riesgos',
                                  subtitulo: 'Preparados para imprevistos',
                                  icono: Icons.shield_outlined,
                                  ruta: '/gestion/riesgos',
                                  contenido: _Riesgos(idProyecto: proyecto),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        );
      },
    );
  }
}

class _BodaHero extends StatelessWidget {
  const _BodaHero({
    required this.informacion,
    required this.matrimonio,
    required this.proyecto,
  });
  final Map<String, dynamic> informacion, matrimonio, proyecto;
  @override
  Widget build(BuildContext context) {
    String nombre(dynamic persona) {
      final p = _map(persona);
      return (p['nombres']?.toString() ?? '').trim();
    }

    final nombres = [
      nombre(informacion['pareja1']),
      nombre(informacion['pareja2']),
    ].where((n) => n.isNotEmpty).join(' & ');
    final fechaTexto = matrimonio['fechaMatrimonio']?.toString();
    final fecha = fechaTexto == null ? null : DateTime.tryParse(fechaTexto);
    final hoy = DateTime.now();
    final dias = fecha == null
        ? null
        : DateTime(
            fecha.year,
            fecha.month,
            fecha.day,
          ).difference(DateTime(hoy.year, hoy.month, hoy.day)).inDays;
    final etiqueta = dias == null
        ? 'Fecha aún no definida'
        : dias > 0
        ? 'Faltan $dias ${dias == 1 ? 'día' : 'días'}'
        : dias == 0
        ? '¡Hoy es el gran día!'
        : 'Una celebración para recordar';
    const meses = [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ];
    final fechaFormateada = fecha == null
        ? 'Definan la fecha de su celebración'
        : '${fecha.day} de ${meses[fecha.month - 1]} de ${fecha.year}';
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF6750A4), Color(0xFF8B72BC)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(22),
        boxShadow: [
          BoxShadow(
            color: AppColors.primary.withValues(alpha: .18),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.favorite_rounded, color: Colors.white, size: 18),
              SizedBox(width: 8),
              Text(
                'SU GRAN DÍA',
                style: TextStyle(
                  color: Colors.white70,
                  fontSize: 12,
                  letterSpacing: 1.2,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            nombres.isEmpty
                ? (proyecto['nombre']?.toString() ?? 'Nuestra boda')
                : nombres,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            fechaFormateada,
            style: const TextStyle(color: Colors.white, fontSize: 15),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: .18),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              etiqueta,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ModuloCard extends StatelessWidget {
  const _ModuloCard({
    required this.titulo,
    required this.subtitulo,
    required this.icono,
    required this.ruta,
    required this.contenido,
  });
  final String titulo, subtitulo, ruta;
  final IconData icono;
  final Widget contenido;
  @override
  Widget build(BuildContext context) => AppCard(
    elevated: true,
    borderColor: AppColors.primary.withValues(alpha: .18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFF1ECFA),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icono, color: AppColors.primary),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titulo,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    subtitulo,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Abrir $titulo',
              onPressed: () => context.go(ruta),
              icon: const Icon(
                Icons.arrow_forward_rounded,
                color: AppColors.primary,
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        contenido,
      ],
    ),
  );
}

class _Presupuesto extends ConsumerWidget {
  const _Presupuesto({required this.idMatrimonio});
  final String idMatrimonio;
  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(presupuestoResumenProvider(idMatrimonio))
      .when(
        loading: () => const _Cargando(),
        error: (error, _) =>
            error is DioException && error.response?.statusCode == 404
            ? const Text('Aún no hay un presupuesto registrado.')
            : _ErrorModulo(
                onRetry: () =>
                    ref.invalidate(presupuestoResumenProvider(idMatrimonio)),
              ),
        data: (r) {
          final total = _numero(r['monto_total']);
          final pagado = _numero(r['monto_pagado']);
          final comprometido = _numero(r['monto_comprometido']);
          final moneda = r['moneda'] == 'USD' ? 'US\$' : 'S/.';
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Progreso(
                valor: pagado,
                total: total,
                texto:
                    '${_dinero(pagado, moneda)} pagado de ${_dinero(total, moneda)}',
              ),
              const SizedBox(height: 15),
              _Detalles(
                datos: [
                  (_dinero(comprometido, moneda), 'Proyectado / comprometido'),
                  (_dinero(_numero(r['disponible']), moneda), 'Disponible'),
                ],
              ),
            ],
          );
        },
      );
}

class _Invitados extends ConsumerWidget {
  const _Invitados({required this.idMatrimonio});
  final String idMatrimonio;
  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(invitadosResumenProvider(idMatrimonio))
      .when(
        loading: () => const _Cargando(),
        error: (_, _) => _ErrorModulo(
          onRetry: () => ref.invalidate(invitadosResumenProvider(idMatrimonio)),
        ),
        data: (r) {
          final total = _numero(r['total_invitados']).toInt();
          final confirmados = _numero(r['confirmados']).toInt();
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Progreso(
                valor: confirmados,
                total: total,
                texto: '$confirmados de $total invitados confirmados',
              ),
              const SizedBox(height: 15),
              _Detalles(
                datos: [
                  (
                    '${_numero(r['asistentes_confirmados']).toInt()}',
                    'Asistentes confirmados',
                  ),
                  (
                    '${_numero(r['pendientes']).toInt()}',
                    'Respuestas pendientes',
                  ),
                ],
              ),
            ],
          );
        },
      );
}

class _Proveedores extends ConsumerWidget {
  const _Proveedores({required this.idMatrimonio});
  final String idMatrimonio;
  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(proveedoresMatrimonioProvider(idMatrimonio))
      .when(
        loading: () => const _Cargando(),
        error: (_, _) => _ErrorModulo(
          onRetry: () =>
              ref.invalidate(proveedoresMatrimonioProvider(idMatrimonio)),
        ),
        data: (items) {
          final contratados = items
              .where((p) => p['estadoSeleccion'] == 'SELECCIONADO')
              .length;
          final considerados = items
              .where((p) => p['estadoSeleccion'] == 'CONSIDERADO')
              .length;
          final costos = ref.watch(presupuestoCostosProvider(idMatrimonio));
          final pagados = costos.whenData(
            (lista) => items.where((p) {
              final asociados = lista
                  .where(
                    (c) =>
                        c['idMatrimonioProveedor'] ==
                        p['idMatrimonioProveedor'],
                  )
                  .toList();
              return asociados.isNotEmpty &&
                  asociados.every((c) => c['estado'] == 'PAGADO');
            }).length,
          );
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Progreso(
                valor: contratados,
                total: items.length,
                texto:
                    '$contratados de ${items.length} proveedores contratados',
              ),
              const SizedBox(height: 15),
              _Detalles(
                datos: [
                  ('$considerados', 'En consideración'),
                  if (pagados.hasValue)
                    ('${pagados.value}', 'Con costos pagados'),
                ],
              ),
            ],
          );
        },
      );
}

class _Riesgos extends ConsumerWidget {
  const _Riesgos({required this.idProyecto});
  final String idProyecto;
  @override
  Widget build(BuildContext context, WidgetRef ref) => ref
      .watch(riesgosProvider(idProyecto))
      .when(
        loading: () => const _Cargando(),
        error: (_, _) => _ErrorModulo(
          onRetry: () => ref.invalidate(riesgosProvider(idProyecto)),
        ),
        data: (items) {
          final altos = items.where((r) => r['severidad'] == 'ALTO').length;
          final medios = items.where((r) => r['severidad'] == 'MEDIO').length;
          final bajos = items.where((r) => r['severidad'] == 'BAJO').length;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${items.length} riesgos identificados',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: SizedBox(
                  height: 9,
                  child: Row(
                    children: [
                      if (altos > 0)
                        Expanded(
                          flex: altos,
                          child: Container(color: AppColors.error),
                        ),
                      if (medios > 0)
                        Expanded(
                          flex: medios,
                          child: Container(color: AppColors.warning),
                        ),
                      if (bajos > 0)
                        Expanded(
                          flex: bajos,
                          child: Container(color: AppColors.success),
                        ),
                      if (items.isEmpty)
                        Expanded(
                          child: Container(color: const Color(0xFFECE7F2)),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 15),
              _Detalles(
                datos: [
                  ('$altos', 'Altos'),
                  ('$medios', 'Medios'),
                  ('$bajos', 'Bajos'),
                ],
              ),
            ],
          );
        },
      );
}

class _Progreso extends StatelessWidget {
  const _Progreso({
    required this.valor,
    required this.total,
    required this.texto,
  });
  final num valor, total;
  final String texto;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(texto, style: const TextStyle(fontWeight: FontWeight.w700)),
      const SizedBox(height: 10),
      ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: LinearProgressIndicator(
          minHeight: 8,
          value: total > 0 ? (valor / total).clamp(0.0, 1.0).toDouble() : 0,
          backgroundColor: const Color(0xFFECE7F2),
          color: AppColors.primary,
        ),
      ),
    ],
  );
}

class _Detalles extends StatelessWidget {
  const _Detalles({required this.datos});
  final List<(String, String)> datos;
  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 24,
    runSpacing: 12,
    children: [
      for (final dato in datos)
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              dato.$1,
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
            ),
            Text(
              dato.$2,
              style: const TextStyle(
                color: AppColors.textSecondary,
                fontSize: 12,
              ),
            ),
          ],
        ),
    ],
  );
}

class _Cargando extends StatelessWidget {
  const _Cargando();
  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(vertical: 20),
    child: Center(child: CircularProgressIndicator()),
  );
}

class _ErrorModulo extends StatelessWidget {
  const _ErrorModulo({required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      const Text('No se pudo cargar esta información.'),
      TextButton.icon(
        onPressed: onRetry,
        icon: const Icon(Icons.refresh),
        label: const Text('Reintentar'),
      ),
    ],
  );
}

Map<String, dynamic> _map(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
List<Map<String, dynamic>> _lista(dynamic value) => value is List
    ? value.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
    : [];
double _numero(dynamic value) => value is num
    ? value.toDouble()
    : double.tryParse(value?.toString() ?? '') ?? 0;
String _dinero(num valor, String moneda) =>
    '$moneda ${valor.toStringAsFixed(2)}';
