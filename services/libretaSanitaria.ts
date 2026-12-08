import type { ReglaNormativa, UnidadComputo } from "./libretaSanitariaNormativa";

export const CUPO_CORTO_TRATAMIENTO = 25;
export const VERSION_NORMATIVA_ACTUAL = "Decreto Acuerdo 1092/2015 - Artículo 16";

export type TipoLicencia = string;
export type EstadoRegistro = "declarada" | "rectificada" | "anulada";

export type RegistroLicencia = {
  id: string;
  tipoLicencia: TipoLicencia;
  articulo: string;
  reglaId: string;
  unidad: UnidadComputo;
  fechaInicio: string;
  fechaFin: string;
  cantidad: number;
  dias?: number;
  estado: EstadoRegistro;
  numeroCertificado?: string;
  observaciones?: string;
  creadoEn: string;
  actualizadoEn: string;
  versionNormativa: string;
};

export type MovimientoAuditoria = {
  id: string;
  registroId: string;
  accion: "creada" | "rectificada" | "anulada";
  fecha: string;
  datosAnteriores?: Partial<RegistroLicencia>;
  datosNuevos?: Partial<RegistroLicencia>;
};

export type LibretaSanitaria = {
  uid: string;
  jurisdiccion: string;
  fechaCreacion: string;
  fechaActualizacion: string;
  versionNormativa: string;
  historialCompleto: boolean;
  registros: RegistroLicencia[];
  movimientos: MovimientoAuditoria[];
};

export const LIBRETAS_COLLECTION = "libretas_sanitarias";
export const construirRutaLibreta = (uid: string) => `${LIBRETAS_COLLECTION}/${uid}`;

export type ResumenAnual = {
  anio: number;
  cupo: number;
  utilizados: number;
  disponibles: number;
  exceso: number;
  parcial: boolean;
};

export type ResumenRegla = {
  utilizados: number;
  disponibles: number | null;
  exceso: number | null;
  saldoDefinitivo: boolean;
};

const utcDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

const isValidDate = (date: Date, value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const parseFechaArgentina = (value: string): string | null => {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = utcDate(iso);
  return isValidDate(date, iso) ? iso : null;
};

export const formatFechaArgentina = (iso: string) => {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
};

export const calcularDiasCorridos = (fechaInicio: string, fechaFin: string) => {
  const inicio = utcDate(fechaInicio);
  const fin = utcDate(fechaFin);
  return Math.floor((fin.getTime() - inicio.getTime()) / 86400000) + 1;
};

export const distribuirDiasPorAnio = (fechaInicio: string, fechaFin: string) => {
  const inicio = utcDate(fechaInicio);
  const fin = utcDate(fechaFin);
  const resultado: Record<number, number> = {};
  for (let cursor = inicio; cursor <= fin; cursor = new Date(cursor.getTime() + 86400000)) {
    const anio = cursor.getUTCFullYear();
    resultado[anio] = (resultado[anio] || 0) + 1;
  }
  return resultado;
};

export const periodosSeSuperponen = (
  aInicio: string,
  aFin: string,
  bInicio: string,
  bFin: string,
) => aInicio <= bFin && bInicio <= aFin;

export const calcularResumenAnual = (
  registros: RegistroLicencia[],
  anio: number,
): ResumenAnual => {
  const utilizados = registros
    .filter((registro) => registro.estado !== "anulada" && (registro.reglaId === "art16" || registro.articulo === "16"))
    .reduce((total, registro) => total + (distribuirDiasPorAnio(registro.fechaInicio, registro.fechaFin)[anio] || 0), 0);
  const exceso = Math.max(0, utilizados - CUPO_CORTO_TRATAMIENTO);
  return {
    anio,
    cupo: CUPO_CORTO_TRATAMIENTO,
    utilizados,
    disponibles: Math.max(0, CUPO_CORTO_TRATAMIENTO - utilizados),
    exceso,
    parcial: true,
  };
};

export const calcularResumenRegla = (
  registros: RegistroLicencia[],
  regla: ReglaNormativa,
  anio: number,
): ResumenRegla => {
  const propios = registros.filter((registro) => registro.estado !== "anulada" && registro.reglaId === regla.id);
  const utilizados = propios.reduce((total, registro) => {
    if (regla.unidad === "dias_corridos") {
      return total + (distribuirDiasPorAnio(registro.fechaInicio, registro.fechaFin)[anio] || 0);
    }
    return registro.fechaInicio.slice(0, 4) === String(anio) ? total + registro.cantidad : total;
  }, 0);
  if (regla.modoSaldo !== "anual_estimado" || regla.cupo === undefined) {
    return { utilizados, disponibles: null, exceso: null, saldoDefinitivo: false };
  }
  const exceso = Math.max(0, utilizados - regla.cupo);
  return {
    utilizados,
    disponibles: Math.max(0, regla.cupo - utilizados),
    exceso,
    saldoDefinitivo: false,
  };
};

export const crearRegistroLocal = (datos: {
  regla: ReglaNormativa;
  fechaInicio: string;
  fechaFin: string;
  cantidad?: number;
  numeroCertificado?: string;
  observaciones?: string;
}): RegistroLicencia => {
  const ahora = new Date().toISOString();
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tipoLicencia: datos.regla.nombre,
    articulo: datos.regla.articulo,
    reglaId: datos.regla.id,
    unidad: datos.regla.unidad,
    cantidad: datos.cantidad ?? calcularDiasCorridos(datos.fechaInicio, datos.fechaFin),
    fechaInicio: datos.fechaInicio,
    fechaFin: datos.fechaFin,
    dias: datos.regla.unidad === "dias_corridos" ? calcularDiasCorridos(datos.fechaInicio, datos.fechaFin) : undefined,
    estado: "declarada",
    numeroCertificado: datos.numeroCertificado?.trim() || undefined,
    observaciones: datos.observaciones?.trim() || undefined,
    creadoEn: ahora,
    actualizadoEn: ahora,
    versionNormativa: datos.regla.version,
  };
};

// La APP actualmente autentica por DNI y no expone un Firebase Auth UID.
// Este módulo no habilita escrituras Firestore hasta contar con autenticación
// y reglas que aíslen cada documento por request.auth.uid.
export const ESCRITURA_REMOTA_HABILITADA = false;
