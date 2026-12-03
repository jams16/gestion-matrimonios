import { Temporal } from 'temporal-polyfill';
import { PrismaProyectosRepository } from './prisma-proyectos.repository';

describe('Resumen de matrimonios', () => {
  it('entrega la fecha como ISO, conserva fechas nulas y ordena por fecha', async () => {
    const fecha = Temporal.Instant.from('2042-11-19T00:00:00Z');
    const db = {
      Matrimonio: { all: async () => [
        { idMatrimonio: 'sin-fecha', idProyecto: 'p2', fechaMatrimonio: null, estado: true },
        { idMatrimonio: 'con-fecha', idProyecto: 'p1', fechaMatrimonio: fecha, estado: true },
      ] },
      Proyecto: { all: async () => [
        { idProyecto: 'p1', idPm: 1, nombre: 'Boda', estado: true },
        { idProyecto: 'p2', idPm: 1, nombre: 'Borrador', estado: true },
      ] },
      FaseProyecto: { all: async () => [] },
      Ubigeo: { all: async () => [] },
      Usuario: { all: async () => [] },
      PersonaNatural: { all: async () => [] },
    };
    const repo = new PrismaProyectosRepository({ client: { orm: { public: db } } } as never);

    const resultado = await repo.listarResumenMatrimonios(undefined, 1);

    expect(resultado.map((item) => item.idMatrimonio)).toEqual(['con-fecha', 'sin-fecha']);
    expect(resultado[0].fechaMatrimonio).toBe('2042-11-19T00:00:00Z');
    expect(resultado[1].fechaMatrimonio).toBeNull();
    expect(JSON.parse(JSON.stringify(resultado))[0].fechaMatrimonio).toBe('2042-11-19T00:00:00Z');
  });
});
