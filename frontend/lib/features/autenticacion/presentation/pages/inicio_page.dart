import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/responsive/app_breakpoints.dart';
import '../../../../app/responsive/app_layout.dart';
import '../../../../app/responsive/responsive_layout.dart';
import '../../../../app/theme/app_colors.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/app_icon_button.dart';
import '../../../../core/widgets/feedback/app_snackbar.dart';
import '../../../../core/widgets/overlays/app_bottom_sheet.dart';
import '../../../../core/widgets/overlays/app_profile_menu.dart';
import '../../../../core/widgets/navigation/app_bottom_navigation.dart';
import '../../../../core/widgets/navigation/app_navigation_item.dart';
import '../../../../core/widgets/navigation/app_navigation_rail.dart';
import '../../../../core/widgets/navigation/app_sidebar.dart';
import '../../../../core/widgets/navigation/app_top_bar.dart';
import '../../../../app/router/route_names.dart';
import '../../infrastructure/auth_api.dart';
import '../../infrastructure/auth_session.dart';
import '../../../cronograma/infrastructure/cronograma_api.dart';
import '../../../presupuesto/infrastructure/presupuesto_api.dart';
import '../../../riesgos/infrastructure/riesgos_api.dart';
import '../../../home/presentation/home_page.dart';

class InicioPage extends StatefulWidget {
  const InicioPage({
    super.key,
    this.nombre,
    this.seccion = 0,
    this.contenidoPlan,
    this.contenidoGestion,
    this.contenidoProveedores,
    this.contenidoExtra,
    this.sinSeleccionNavegacion = false,
    this.ocultarNavegacion = false,
    this.ocultarVolverHeader = false,
  });

  final Object? nombre;
  final int seccion;
  final Widget? contenidoPlan;
  final Widget? contenidoGestion;
  final Widget? contenidoProveedores;
  final Widget? contenidoExtra;
  final bool sinSeleccionNavegacion;
  final bool ocultarNavegacion;
  final bool ocultarVolverHeader;

  @override
  State<InicioPage> createState() => _InicioPageState();
}

class _InicioPageState extends State<InicioPage> {
  static bool _sidebarContraido = false;
  int _seccionActual = 0;
  String? _nombreSesion;
  List<Map<String, dynamic>> _notificacionesPresupuesto = const [];

  static const _itemsBase = [
    AppNavigationItem(
      label: 'Home',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home,
    ),
    AppNavigationItem(
      label: 'Plan',
      icon: Icons.auto_awesome_mosaic_outlined,
      selectedIcon: Icons.auto_awesome_mosaic,
    ),
    AppNavigationItem(
      label: 'Gestion',
      icon: Icons.account_tree_outlined,
      selectedIcon: Icons.account_tree,
    ),
    AppNavigationItem(
      label: 'Proveedores',
      icon: Icons.storefront_outlined,
      selectedIcon: Icons.storefront,
    ),
  ];
  static const _rutas = ['/home', '/plan', '/gestion', '/proveedores'];

  @override
  void initState() {
    super.initState();
    _seccionActual = widget.seccion;
    _cargarNombreSesion();
    _cargarNotificaciones();
    if (widget.contenidoExtra == null &&
        widget.seccion != 1 &&
        !AuthSession.planificacionConfirmada) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        final idProyecto = AuthSession.idProyectoActivo;
        if (idProyecto != null) {
          context.go(RouteNames.plan);
        } else {
          context.go(RouteNames.plan, extra: _nombreCompleto);
        }
      });
    }
  }

  Future<void> _cargarNombreSesion() async {
    final nombre = await AuthSession.obtenerNombreCompleto();
    if (mounted && nombre != null && nombre.trim().isNotEmpty) {
      setState(() => _nombreSesion = nombre.trim());
    }
  }

  Future<void> _cargarNotificaciones() async {
    final proyecto = AuthSession.idProyectoActivo;
    if (proyecto == null) return;
    try {
      final raw = await CronogramaApi().obtenerMatrimonio(proyecto);
      final matrimonio = raw['matrimonio'] is Map
          ? Map<String, dynamic>.from(raw['matrimonio'] as Map)
          : raw;
      final id = (matrimonio['idMatrimonio'] ?? matrimonio['id_matrimonio'])
          ?.toString();
      if (id == null || id.isEmpty) return;
      final items = await PresupuestoApi().notificaciones(id);
      if (mounted) setState(() => _notificacionesPresupuesto = items);
    } catch (_) {
      // Las alertas no deben impedir navegar si la conexion esta temporalmente
      // indisponible; el panel permite volver a intentarlo.
    }
  }

  Future<void> _abrirNotificaciones() async {
    await _cargarNotificaciones();
    if (!mounted) return;
    final pendientes = _notificacionesPresupuesto
        .where((item) => item['leida'] != true)
        .toList();
    await AppBottomSheet.show<void>(
      context,
      title: 'Notificaciones',
      description: pendientes.isEmpty
          ? 'No tienes alertas financieras pendientes.'
          : '${pendientes.length} alerta(s) pendiente(s).',
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(width: double.infinity, child: FilledButton.icon(onPressed: _reportarIncidente, icon: const Icon(Icons.report_problem_outlined), label: const Text('Reportar incidente'))),
          const SizedBox(height: 12),
          _notificacionesPresupuesto.isEmpty
          ? const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Center(child: Text('No hay notificaciones por mostrar.')),
            )
          : Column(
              children: _notificacionesPresupuesto.map((item) {
                final leida = item['leida'] == true;
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(
                    color: leida ? null : const Color(0xFFF4F0FB),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: ListTile(
                    leading: Icon(
                      leida
                          ? Icons.notifications_none_outlined
                          : Icons.notifications_active_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(item['titulo']?.toString() ?? 'Alerta'),
                    subtitle: Text(item['mensaje']?.toString() ?? ''),
                    trailing: leida
                        ? null
                        : TextButton(
                            onPressed: () async {
                              final proyecto = AuthSession.idProyectoActivo;
                              if (proyecto == null) return;
                              final raw = await CronogramaApi()
                                  .obtenerMatrimonio(proyecto);
                              final matrimonio = raw['matrimonio'] is Map
                                  ? Map<String, dynamic>.from(
                                      raw['matrimonio'] as Map,
                                    )
                                  : raw;
                              final id =
                                  (matrimonio['idMatrimonio'] ??
                                          matrimonio['id_matrimonio'])
                                      ?.toString();
                              if (id == null) return;
                              await PresupuestoApi().leerNotificacion(
                                id,
                                item['idNotificacion'].toString(),
                              );
                              await _cargarNotificaciones();
                              if (mounted) Navigator.pop(context);
                            },
                            child: const Text('Leida'),
                          ),
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Future<void> _reportarIncidente() async {
    final proyecto = AuthSession.idProyectoActivo;
    if (proyecto == null) return;
    final api = RiesgosApi();
    final riesgos = await api.listar(proyecto);
    if (!mounted || riesgos.isEmpty) { if (mounted) AppSnackbar.show(context, message: 'No hay riesgos seleccionados para este matrimonio.', type: AppSnackbarType.info); return; }
    var riesgo = riesgos.first;
    var planes = await api.planes(proyecto, riesgo['idRiesgo'].toString());
    final descripcion = TextEditingController(); final gasto = TextEditingController();
    if (!mounted) return;
    final ok = await showDialog<bool>(context: context, builder: (d) => StatefulBuilder(builder: (c, set) => AlertDialog(title: const Text('Reportar incidente'), content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [DropdownButtonFormField<Map<String,dynamic>>(value: riesgo, isExpanded: true, decoration: const InputDecoration(labelText: 'Riesgo'), items: riesgos.map((r)=>DropdownMenuItem(value:r,child:Text(r['nombre']?.toString()??'Riesgo',overflow:TextOverflow.ellipsis))).toList(), onChanged:(r) async { if(r==null)return; final nuevos=await api.planes(proyecto,r['idRiesgo'].toString()); set(() { riesgo=r; planes=nuevos; }); }), const SizedBox(height:12), DropdownButtonFormField<String>(value: planes.isEmpty?null:planes.first['idPlanContingencia'].toString(), decoration: const InputDecoration(labelText: 'Plan de respuesta'), items: planes.map((p)=>DropdownMenuItem(value:p['idPlanContingencia'].toString(),child:Text(p['alternativa']?.toString().replaceAll('_',' ')??'Plan'))).toList(), onChanged: (_) {}), const SizedBox(height:12), TextField(controller: descripcion,maxLines:3,decoration:const InputDecoration(labelText:'Incidente ocurrido')), const SizedBox(height:12), TextField(controller:gasto,keyboardType:TextInputType.number,decoration:const InputDecoration(labelText:'Gastos incurridos (opcional)'))])), actions:[TextButton(onPressed:()=>Navigator.pop(d,false),child:const Text('Cancelar')),FilledButton(onPressed: planes.isEmpty?null:()=>Navigator.pop(d,true),child:const Text('Reportar'))])));
    if(ok!=true||planes.isEmpty||descripcion.text.trim().isEmpty)return;
    await api.reportarIncidencia(proyecto, riesgo['idRiesgo'].toString(), {'descripcion':descripcion.text.trim(),'idPlanContingencia':planes.first['idPlanContingencia'],'gastoIncurrido':double.tryParse(gasto.text.trim())??0});
    if(mounted) AppSnackbar.show(context,message:'Incidente reportado y plan activado.',type:AppSnackbarType.success);
  }

  String get _nombreCompleto {
    final nombre = widget.nombre?.toString().trim() ?? _nombreSesion;
    return nombre == null || nombre.isEmpty ? 'Wedding Planner' : nombre;
  }

  void _seleccionar(int index) {
    if (index != 1 && !AuthSession.planificacionConfirmada) {
      AppSnackbar.show(
        context,
        message: 'Confirma primero la planificación del cronograma.',
        type: AppSnackbarType.warning,
      );
      return;
    }
    if (index != _seccionActual) {
      context.go(_rutas[index], extra: _nombreCompleto);
    }
  }

  List<AppNavigationItem> get _items => _itemsBase
      .asMap()
      .entries
      .map(
        (entry) => AppNavigationItem(
          label: entry.value.label,
          icon: entry.value.icon,
          selectedIcon: entry.value.selectedIcon,
          disabled: entry.key != 1 && !AuthSession.planificacionConfirmada,
        ),
      )
      .toList(growable: false);

  Future<void> _cerrarSesion() async {
    final refreshToken = await AuthSession.obtenerRefreshToken();
    try {
      if (refreshToken != null) await AuthApi().cerrarSesion(refreshToken);
    } finally {
      await AuthSession.limpiar();
      if (mounted) context.go('/bienvenida');
    }
  }

  Widget _tarjeta(String titulo, String descripcion, IconData icono) {
    final tema = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icono, color: tema.colorScheme.primary),
            const SizedBox(width: AppSpacing.lg),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titulo,
                    style: tema.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(descripcion, style: tema.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _contenido() {
    if (widget.contenidoExtra != null) {
      return widget.contenidoExtra!;
    }
    if (_seccionActual == 0) {
      return HomePage(idProyecto: AuthSession.idProyectoActivo);
    }
    if (_seccionActual == 1 && widget.contenidoPlan != null) {
      return widget.contenidoPlan!;
    }
    if (_seccionActual == 2 && widget.contenidoGestion != null) {
      return widget.contenidoGestion!;
    }
    if (_seccionActual == 3 && widget.contenidoProveedores != null) {
      return widget.contenidoProveedores!;
    }
    final tarjeta = switch (_seccionActual) {
      0 => _tarjeta(
        'Vista general',
        'Aqui veras los avances y recordatorios importantes de tu boda.',
        Icons.insights_outlined,
      ),
      1 => _tarjeta(
        'Por empezar',
        'Aun no tienes actividades planificadas.',
        Icons.playlist_add_outlined,
      ),
      2 => _tarjeta(
        'Sin pendientes',
        'No hay pendientes de Presupuesto ni Invitados para gestionar.',
        Icons.check_circle_outline,
      ),
      _ => _tarjeta(
        'Directorio vacio',
        'Anade proveedores cuando estes listo para comparar tus opciones.',
        Icons.store_outlined,
      ),
    };
    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(
        horizontal: AppLayout.desktopPagePadding,
        vertical: AppSpacing.xl,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: AppLayout.maxMediumWidth),
          child: _seccionActual == 0
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Hola, $_nombreCompleto',
                      style: Theme.of(context).textTheme.headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: AppSpacing.xl),
                    tarjeta,
                  ],
                )
              : tarjeta,
        ),
      ),
    );
  }

  List<Widget> _accionesAppBar() => [
    Stack(
      clipBehavior: Clip.none,
      children: [
        AppIconButton(
          icon: Icons.notifications_none_outlined,
          tooltip: 'Notificaciones',
          onPressed: _abrirNotificaciones,
        ),
        if (_notificacionesPresupuesto.any((item) => item['leida'] != true))
          Positioned(
            top: 7,
            right: 7,
            child: Container(
              width: 8,
              height: 8,
              decoration: const BoxDecoration(
                color: AppColors.error,
                shape: BoxShape.circle,
              ),
            ),
          ),
      ],
    ),
    AppProfileMenu(
      nombreCompleto: _nombreCompleto,
      onSelected: _seleccionarMenuPerfil,
    ),
  ];

  void _seleccionarMenuPerfil(AppProfileMenuAction opcion) {
    if (opcion == AppProfileMenuAction.cerrarSesion) _cerrarSesion();
    if (opcion == AppProfileMenuAction.misBodas) {
      context.go(RouteNames.matrimonios, extra: true);
    }
    if (opcion == AppProfileMenuAction.riesgos) context.go('/gestion/riesgos');
    if (opcion == AppProfileMenuAction.misPlantillas) {
      context.go('/plantillas-edt');
    }
    if (opcion == AppProfileMenuAction.misProveedores) {
      context.go('/mis-proveedores');
    }
  }

  Widget _navegacionConSombra(Widget child) => Container(
    decoration: BoxDecoration(
      boxShadow: [
        BoxShadow(
          color: AppColors.textPrimary.withValues(alpha: 0.07),
          blurRadius: 12,
          offset: const Offset(4, 0),
        ),
      ],
    ),
    child: child,
  );

  Widget _navegacionDesktop(Color fondo, Color indicador) {
    if (!_sidebarContraido) {
      return _navegacionConSombra(
        AppSidebar(
          backgroundColor: fondo,
          indicatorColor: AppColors.primary,
          selectedForegroundColor: Colors.white,
          items: _items,
          selectedIndex: _seccionActual,
          sinSeleccion: widget.sinSeleccionNavegacion,
          onDestinationSelected: _seleccionar,
          header: Row(
            children: [
              const Expanded(
                child: Text(
                  'WeddingApp',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                tooltip: 'Contraer menu',
                onPressed: () => setState(() => _sidebarContraido = true),
                icon: const Icon(Icons.menu_open),
              ),
            ],
          ),
        ),
      );
    }
    return _navegacionConSombra(
      AppNavigationRail(
        backgroundColor: fondo,
        indicatorColor: indicador,
        selectedForegroundColor: Colors.white,
        selectedLabelColor: AppColors.textPrimary,
        items: _items,
        selectedIndex: _seccionActual,
        sinSeleccion: widget.sinSeleccionNavegacion,
        onDestinationSelected: _seleccionar,
        leading: IconButton(
          tooltip: 'Desplegar menu',
          onPressed: () => setState(() => _sidebarContraido = false),
          icon: const Icon(Icons.menu),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    const fondoNavegacion = AppColors.background;
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppTopBar(
        title: AuthSession.nombreProyectoActivo ?? 'WeddingApp',
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        automaticallyImplyLeading: !widget.ocultarVolverHeader,
        actions: _accionesAppBar(),
      ),
      body: ResponsiveLayout(
        mobile: _contenido(),
        tablet: widget.ocultarNavegacion
            ? _contenido()
            : Row(
                children: [
                  _navegacionConSombra(
                    AppNavigationRail(
                      backgroundColor: fondoNavegacion,
                      indicatorColor: AppColors.primary,
                      selectedForegroundColor: Colors.white,
                      selectedLabelColor: AppColors.textPrimary,
                      items: _items,
                      selectedIndex: _seccionActual,
                      sinSeleccion: widget.sinSeleccionNavegacion,
                      onDestinationSelected: _seleccionar,
                    ),
                  ),
                  Expanded(child: _contenido()),
                ],
              ),
        desktop: widget.ocultarNavegacion
            ? _contenido()
            : Row(
                children: [
                  _navegacionDesktop(fondoNavegacion, AppColors.primary),
                  Expanded(child: _contenido()),
                ],
              ),
      ),
      bottomNavigationBar:
          !widget.ocultarNavegacion &&
              MediaQuery.sizeOf(context).width < AppBreakpoints.mobile
          ? AppBottomNavigation(
              backgroundColor: fondoNavegacion,
              indicatorColor: AppColors.primary,
              selectedForegroundColor: Colors.white,
              selectedLabelColor: AppColors.textPrimary,
              items: _items,
              selectedIndex: _seccionActual,
              sinSeleccion: widget.sinSeleccionNavegacion,
              onDestinationSelected: _seleccionar,
            )
          : null,
    );
  }
}
