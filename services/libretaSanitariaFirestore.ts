import type { ReglaNormativa } from "./libretaSanitariaNormativa";

/**
 * Modelo de almacenamiento previsto para la Libreta Sanitaria.
 *
 * Este módulo sólo prepara las rutas y el contrato de datos. No realiza
 * lecturas ni escrituras Firestore mientras la APP no tenga una identidad
 * Firebase Auth verificable.
 */
export const LICENCIAS_COLLECTION = "licencias" as const;

/**
 * Una categoría Firestore por régimen normativo. El grupo 20/21/22 comparte
 * documento, pero conserva el artículo elegido en el registro.
 */
export const ARTICULO_DOCUMENTO_POR_REGLA_ID: Record<string, string> = {
  art16: "articulo_16",
  "arts20-21-22": "articulos_20_21_22",
  art30: "articulo_30",
  art35: "articulo_35",
  art36: "articulo_36",
  art41: "articulo_41",
  art45: "articulo_45",
  art52: "articulo_52",
  art55: "articulo_55",
};

export const articuloDocumentoDesdeRegla = (reglaId: string): string | null =>
  ARTICULO_DOCUMENTO_POR_REGLA_ID[reglaId] || null;

export const construirRutaArticulo = (reglaId: string): string | null => {
  const articulo = articuloDocumentoDesdeRegla(reglaId);
  return articulo ? `${LICENCIAS_COLLECTION}/${articulo}` : null;
};

export const construirRutaRegistros = (reglaId: string): string | null => {
  const rutaArticulo = construirRutaArticulo(reglaId);
  return rutaArticulo ? `${rutaArticulo}/registros` : null;
};

export const construirRutaRegistro = (reglaId: string, registroId: string): string | null => {
  const rutaRegistros = construirRutaRegistros(reglaId);
  const id = String(registroId || "").trim();
  return rutaRegistros && id ? `${rutaRegistros}/${id}` : null;
};

/**
 * Contrato lógico para el documento de artículo. Los timestamps deben ser
 * serverTimestamp/Timestamp en la implementación autorizada; nunca strings
 * generados por el cliente.
 */
export type DocumentoArticuloLicencia = {
  articulo: string;
  nombre: string;
  descripcion: string;
  unidad: ReglaNormativa["unidad"];
  periodoReferencia: ReglaNormativa["periodo"];
  cupoReferencia?: number;
  versionNormativa: string;
  activo: boolean;
};

/**
 * Contrato del registro persistente. La identidad efectiva deberá provenir
 * del ID Token verificado por el backend, no de estos campos enviados por la
 * APP.
 */
export type RegistroLicenciaPersistente = {
  dni: string;
  usuarioId: string;
  articulo: string;
  tipoLicencia: string;
  fechaInicio: string;
  fechaFin: string;
  cantidad: number;
  unidad: ReglaNormativa["unidad"];
  dias?: number;
  estado: "vigente" | "rectificada" | "anulada";
  numeroCertificado: string | null;
  observaciones: string;
  versionNormativa: string;
  creadoEn: unknown;
  actualizadoEn: unknown;
  historialCambios: unknown[];
};

/** No activar hasta completar autenticación, backend y reglas Firestore. */
export const PERSISTENCIA_LIBRETA_HABILITADA = false;
