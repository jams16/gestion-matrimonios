import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:frontend/features/proyectos/infrastructure/models/matrimonio_resumen_model.dart';
import 'package:frontend/features/proyectos/presentation/widgets/matrimonio_card.dart';

void main() {
  testWidgets('muestra la fecha civil del resumen con el formato solicitado', (
    tester,
  ) async {
    final matrimonio = MatrimonioResumenModel.fromMap({
      'idMatrimonio': 'matrimonio-1',
      'idProyecto': 'proyecto-1',
      'nombreProyecto': 'Boda de prueba',
      'fechaMatrimonio': '2042-11-19T00:00:00Z',
      'ciudadUbicacion': 'Lima',
      'estado': true,
    });

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MatrimonioCard(matrimonio: matrimonio, onTap: () {}),
        ),
      ),
    );

    expect(find.text('19 de NOV. del 2042'), findsOneWidget);
    expect(find.text('Fecha pendiente'), findsNothing);
  });

  testWidgets('mantiene Fecha pendiente cuando no hay fecha guardada', (
    tester,
  ) async {
    final matrimonio = MatrimonioResumenModel.fromMap({
      'idMatrimonio': 'matrimonio-2',
      'idProyecto': 'proyecto-2',
      'nombreProyecto': 'Borrador',
      'fechaMatrimonio': null,
    });

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MatrimonioCard(matrimonio: matrimonio, onTap: () {}),
        ),
      ),
    );

    expect(find.text('Fecha pendiente'), findsOneWidget);
  });

  test('acepta la fecha en snake_case', () {
    final matrimonio = MatrimonioResumenModel.fromMap({
      'fecha_matrimonio': '2042-11-19T00:00:00Z',
    });
    expect(matrimonio.fechaMatrimonio?.day, 19);
    expect(matrimonio.fechaMatrimonio?.month, 11);
  });
}
