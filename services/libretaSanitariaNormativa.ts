export type UnidadComputo =
  | "dias_corridos"
  | "dias_habiles"
  | "dias_laborables"
  | "horas_mensuales"
  | "dias_mensuales"
  | "meses_decenio"
  | "periodo_acumulativo";

export type PeriodoReferencia = "anio_calendario" | "mes" | "decenio" | "regimen_especial";
export type EstadoValidacionNormativa = "contenido_inicial_pendiente_verificacion";
export type ModoSaldo = "anual_estimado" | "mensual_pendiente" | "decenio_pendiente" | "no_definitivo";

export type ReglaNormativa = {
  id: string;
  articulo: string;
  nombre: string;
  unidad: UnidadComputo;
  periodo: PeriodoReferencia;
  cupo?: number;
  limitePorEvento?: number;
  goceHaberes: string;
  reglaDescripcion: string;
  condiciones: string[];
  requiereValidacionJuridica: boolean;
  estadoValidacion: EstadoValidacionNormativa;
  version: string;
  modoSaldo: ModoSaldo;
};

export const LIBRETA_NORMATIVA_VERSION = "1092/2015-inicial";

export const CATALOGO_LIBRETA_SANITARIA: ReglaNormativa[] = [
  {
    id: "art16",
    articulo: "16",
    nombre: "Enfermedad de corto tratamiento",
    unidad: "dias_corridos",
    periodo: "anio_calendario",
    cupo: 25,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "25 días corridos por año calendario, continuos o discontinuos, no acumulables al año siguiente.",
    condiciones: [],
    requiereValidacionJuridica: false,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "anual_estimado",
  },
  {
    id: "arts20-21-22",
    articulo: "20, 21 y 22",
    nombre: "Enfermedad de largo tratamiento",
    unidad: "periodo_acumulativo",
    periodo: "regimen_especial",
    goceHaberes: "100%, 50% y sin goce según etapa",
    reglaDescripcion: "Régimen acumulativo de largo tratamiento, con etapas diferenciadas.",
    condiciones: ["1 año con el 100% de haberes.", "6 meses adicionales con el 50%.", "6 meses adicionales sin goce.", "Los períodos discontinuos se acumulan."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art30",
    articulo: "30",
    nombre: "Atención del grupo familiar",
    unidad: "dias_corridos",
    periodo: "anio_calendario",
    cupo: 15,
    goceHaberes: "100% en el tramo inicial",
    reglaDescripcion: "15 días corridos por año calendario, con posibles ampliaciones bajo condiciones distintas.",
    condiciones: ["Hasta 45 días adicionales sin goce, con posible extensión excepcional autorizada."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art35",
    articulo: "35",
    nombre: "Exámenes finales",
    unidad: "dias_laborables",
    periodo: "anio_calendario",
    cupo: 30,
    limitePorEvento: 5,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "30 días laborables por año; máximo de 5 días por examen.",
    condiciones: ["No comprende exámenes parciales.", "Puede tener restricciones al inicio y final del ciclo lectivo."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art36",
    articulo: "36",
    nombre: "Prácticas obligatorias de estudios",
    unidad: "dias_laborables",
    periodo: "anio_calendario",
    cupo: 15,
    limitePorEvento: 5,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "15 días laborables anuales; máximo de 5 días laborables por vez.",
    condiciones: ["Requiere superposición con el horario laboral."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art41",
    articulo: "41",
    nombre: "Capacitación y perfeccionamiento docente",
    unidad: "dias_habiles",
    periodo: "anio_calendario",
    cupo: 10,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "10 días hábiles anuales, continuos o discontinuos.",
    condiciones: ["Comunicación escrita con 5 días de anticipación.", "Cumplimiento de condiciones de auspicio oficial."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art45",
    articulo: "45",
    nombre: "Asuntos particulares sin goce",
    unidad: "meses_decenio",
    periodo: "decenio",
    cupo: 6,
    goceHaberes: "Sin goce de haberes",
    reglaDescripcion: "Hasta 6 meses por decenio, continuos o fraccionados.",
    condiciones: ["Requiere 2 años de antigüedad ininterrumpida.", "Solicitud con 15 días de anticipación.", "Requiere autorización previa."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "decenio_pendiente",
  },
  {
    id: "art52",
    articulo: "52",
    nombre: "Razones especiales o particulares",
    unidad: "dias_habiles",
    periodo: "anio_calendario",
    cupo: 5,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "5 días hábiles anuales, con límite mensual especial.",
    condiciones: ["Máximo 2 días por mes.", "Solicitud con 24 horas de anticipación.", "El caso de horas cátedra requiere tratamiento específico."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
  {
    id: "art55",
    articulo: "55",
    nombre: "Festividades religiosas",
    unidad: "dias_corridos",
    periodo: "anio_calendario",
    cupo: 5,
    goceHaberes: "100% de haberes",
    reglaDescripcion: "Hasta 5 días anuales con goce de haberes.",
    condiciones: ["Requiere certificación de autoridad religiosa y pertenencia a un credo reconocido."],
    requiereValidacionJuridica: true,
    estadoValidacion: "contenido_inicial_pendiente_verificacion",
    version: LIBRETA_NORMATIVA_VERSION,
    modoSaldo: "no_definitivo",
  },
];

export const reglaNormativaPorId = (id: string) =>
  CATALOGO_LIBRETA_SANITARIA.find((regla) => regla.id === id) || CATALOGO_LIBRETA_SANITARIA[0];

export const etiquetaUnidad = (unidad: UnidadComputo) => ({
  dias_corridos: "días corridos",
  dias_habiles: "días hábiles",
  dias_laborables: "días laborables",
  horas_mensuales: "horas mensuales",
  dias_mensuales: "días mensuales",
  meses_decenio: "meses por decenio",
  periodo_acumulativo: "período acumulativo",
}[unidad]);
