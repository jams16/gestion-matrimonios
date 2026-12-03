export interface MatrimonioResumen {
  idMatrimonio: string;
  idProyecto: string;
  nombreProyecto: string | null;
  fechaMatrimonio: string | null;
  ciudadUbicacion: string | null;
  estado: boolean;
  idFaseProyecto: number | null;
  faseProyecto: {
    codigo: string;
    nombre: string;
  } | null;
}
