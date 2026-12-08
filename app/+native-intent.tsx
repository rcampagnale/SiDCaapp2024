import {
  parseAsistenciaQrUrl,
  setPendingExternalQr,
} from "../services/asistenciaQrPending";

type NativeIntentEvent = {
  path: string;
  initial: boolean;
};

const esDeepLinkAsistencia = (path: string) => {
  try {
    const url = new URL(path, "sidca://app");
    return url.protocol === "sidca:" && url.hostname === "asistencia";
  } catch {
    return false;
  }
};

const buildLoginPath = (payload: ReturnType<typeof parseAsistenciaQrUrl>) =>
  `/?externalQr=1&qrS=${encodeURIComponent(
    payload.sessionParam,
  )}&qrC=${encodeURIComponent(payload.codeParam)}&qrT=${encodeURIComponent(
    payload.tipoRegistroQR,
  )}&qrV=${encodeURIComponent(payload.versionQR)}`;

/**
 * Reescribe el deep link recibido desde el lector QR nativo hacia el login.
 * La carga queda sólo en memoria y se procesa después de validar el DNI.
 */
export function redirectSystemPath({ path }: NativeIntentEvent) {
  try {
    if (!esDeepLinkAsistencia(path)) return path;

    const payload = parseAsistenciaQrUrl(path);
    setPendingExternalQr(payload);
    return buildLoginPath(payload);
  } catch {
    // Un QR incompleto no debe dejar la actividad en una ruta inválida.
    return esDeepLinkAsistencia(path) ? "/" : path;
  }
}
