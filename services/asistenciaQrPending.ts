export type TipoRegistroQR = "ingreso" | "salida";

export type AsistenciaQrPayload = {
  sessionParam: string;
  codeParam: string;
  tipoRegistroQR: TipoRegistroQR;
  versionQR: string;
  key: string;
};

let pendingExternalQr: AsistenciaQrPayload | null = null;
let navigationClaimedKey: string | null = null;

const normalizarTipoRegistro = (value?: string | null): TipoRegistroQR =>
  value === "salida" ? "salida" : "ingreso";

/**
 * Parser único para los QR de asistencia, tanto de la cámara interna como
 * de un lector QR externo que abre sidca://asistencia.
 */
export const parseAsistenciaQrUrl = (urlStr: string): AsistenciaQrPayload => {
  const raw = String(urlStr || "").trim();
  const qIndex = raw.indexOf("?");
  if (qIndex === -1) throw new Error("sin query");

  const queryStr = raw.slice(qIndex + 1);
  const params = new URLSearchParams(queryStr);
  const sessionParam = params.get("s") || "auto";
  const codeParam = params.get("c") || "";
  const tipoRegistroQR = normalizarTipoRegistro(params.get("t"));
  const versionQR = params.get("v") || "1";

  if (!sessionParam || !codeParam) throw new Error("faltan params");

  return {
    sessionParam,
    codeParam,
    tipoRegistroQR,
    versionQR,
    key: `${sessionParam}|${codeParam}|${tipoRegistroQR}|${versionQR}`,
  };
};

export const parseAsistenciaQrParams = (params: {
  qrS?: unknown;
  qrC?: unknown;
  qrT?: unknown;
  qrV?: unknown;
}): AsistenciaQrPayload | null => {
  const sessionParam = String(params.qrS ?? "").trim();
  const codeParam = String(params.qrC ?? "").trim();
  if (!sessionParam || !codeParam) return null;

  return parseAsistenciaQrUrl(
    `sidca://asistencia?s=${encodeURIComponent(sessionParam)}&c=${encodeURIComponent(
      codeParam,
    )}&t=${encodeURIComponent(String(params.qrT ?? "ingreso"))}&v=${encodeURIComponent(
      String(params.qrV ?? "1"),
    )}`,
  );
};

export const toAsistenciaQrUrl = (payload: AsistenciaQrPayload): string =>
  `sidca://asistencia?s=${encodeURIComponent(payload.sessionParam)}&c=${encodeURIComponent(
    payload.codeParam,
  )}&t=${encodeURIComponent(payload.tipoRegistroQR)}&v=${encodeURIComponent(
    payload.versionQR,
  )}`;

export const setPendingExternalQr = (payload: AsistenciaQrPayload): boolean => {
  if (pendingExternalQr?.key === payload.key) return false;
  pendingExternalQr = payload;
  return true;
};

export const getPendingExternalQr = (): AsistenciaQrPayload | null =>
  pendingExternalQr;

export const clearPendingExternalQr = () => {
  pendingExternalQr = null;
  navigationClaimedKey = null;
};

export const claimPendingExternalQrNavigation = (key: string): boolean => {
  if (navigationClaimedKey === key) return false;
  navigationClaimedKey = key;
  return true;
};
