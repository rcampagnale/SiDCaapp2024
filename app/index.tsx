import {
  Text,
  TouchableOpacity,
  View,
  Linking,
  ImageBackground,
  TextInput,
  Keyboard,
  Image,
  StatusBar,
  ActivityIndicator,
  ScrollView,
  BackHandler,
  Platform,
} from "react-native";
import styles from "../styles/signin-styles/sign-in-styles";
import { useEffect, useState, useContext, useCallback, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  getDocsFromServer,
  doc,
  getDoc,
  getDocFromServer,
} from "firebase/firestore";
import { firebaseconn } from "@/constants/FirebaseConn";
import * as Application from "expo-application";
import { SidcaContext } from "./_layout";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import { useSidcaAlert } from "../components/SidcaAlert";
import { normalizarNombrePersona } from "../src/utils/personName";
import { normalizarDni } from "../src/utils/dni";
import {
  claimPendingExternalQrNavigation,
  getPendingExternalQr,
  parseAsistenciaQrParams,
  setPendingExternalQr,
} from "../services/asistenciaQrPending";

/* =========================
 * Helpers
 * ========================= */

type LookupDoc = {
  dni?: string | number;
  adherente?: boolean | string | number;
  activo?: boolean | string | number;
  estado?: boolean | string | number;
  afiliadoActivo?: boolean;
  estadoAfiliacion?: string;
  motivo?: string | null;
  whatsapp?: string | number | null;
  wsp?: string | number | null;
  celular?: string | number | null;
  telefono?: string | number | null;
  [key: string]: any;
};

// Normalizar "si/no", true/false, "1"/"0"
const toBool = (v: any): boolean => {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return ["si", "sí", "true", "1", "yes"].includes(s);
  }
  return false;
};

const normalizarEstadoAfiliacion = (v: unknown): string =>
  String(v ?? "").trim().toLowerCase();

// Buscar DNI en string y number.
// Usamos getDocsFromServer (no getDocs) para forzar un viaje real al backend:
// así, si no hay conexión, Firestore rechaza la promesa en vez de devolver
// silenciosamente un resultado vacío que se confundiría con "DNI no encontrado".
const getByDni = async <T extends LookupDoc = LookupDoc>(
  colRef: any,
  dni: string,
  includeDocId = false,
): Promise<T | null> => {
  let qs = await getDocsFromServer(query(colRef, where("dni", "==", dni)));
  if (!qs.empty) {
    const data = qs.docs[0].data() as T;
    return includeDocId
      ? (Object.assign({}, data, { _docId: qs.docs[0].id }) as unknown as T)
      : data;
  }

  const dniNum = Number(dni);
  if (!Number.isNaN(dniNum)) {
    qs = await getDocsFromServer(query(colRef, where("dni", "==", dniNum)));
    if (!qs.empty) {
      const data = qs.docs[0].data() as T;
      return includeDocId
        ? (Object.assign({}, data, { _docId: qs.docs[0].id }) as unknown as T)
        : data;
    }
  }

  return null;
};

const esErrorDeConexion = (error: any) => {
  const codigo = String(error?.code || "").toLowerCase();
  const mensaje = String(error?.message || error || "").toLowerCase();

  return (
    codigo.includes("unavailable") ||
    codigo.includes("deadline-exceeded") ||
    mensaje.includes("offline") ||
    mensaje.includes("backend") ||
    mensaje.includes("network") ||
    mensaje.includes("internet")
  );
};

// Entero robusto
const toInt = (v: any) => {
  const m = String(v ?? "").match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
};

// Leer SOLO desde /config/app (doc válido) + LOGS
const readRemoteConfig = async (db: any) => {
  const ref = doc(db, "config", "app");
  try {
    console.log("[UpdateCheck] Leyendo /config/app desde el servidor…");
    const s = await getDocFromServer(ref);
    const data = s.exists() ? s.data() : {};
    console.log("[UpdateCheck] getDocFromServer OK. Data:", data);
    return data;
  } catch (err: any) {
    console.log(
      "[UpdateCheck] Fallback a getDoc (cache/local). Motivo:",
      err?.message || err
    );
    const s = await getDoc(ref);
    const data = s.exists() ? s.data() : {};
    console.log("[UpdateCheck] getDoc OK. Data:", data);
    return data;
  }
};

export default function SignInApp() {
  const { showAlert, AlertPortal } = useSidcaAlert();
  const [isKeyboardVisible, setKeyboardVisible] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [dniNumber, setDniNumber] = useState<string>("");
  const { setUserData, userData } = useContext(SidcaContext);
  const externalQrParams = useLocalSearchParams<{
    externalQr?: string;
    qrS?: string;
    qrC?: string;
    qrT?: string;
    qrV?: string;
  }>();
  const externalQrNavigationKey = useRef<string | null>(null);

  // Evitar mostrar múltiples alerts en la misma sesión
  const alreadyPromptedRef = useRef(false);

  // Botón atrás cierra la app en esta pantalla
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (Platform.OS === "android") {
          BackHandler.exitApp();
          return true;
        }
        return false;
      };
      const sub = BackHandler.addEventListener(
        "hardwareBackPress",
        onBackPress
      );
      return () => sub.remove();
    }, [])
  );

  const openSocialMedia = (urlMedia: string) => {
    Linking.openURL(urlMedia);
  };

  const db = getFirestore(firebaseconn);
  const usuariosCollection = collection(db, "usuarios");

  // Abrir Play Store
  const goToStore = async () => {
    const pkg = Application.applicationId ?? "com.jakiro12.one";
    const marketUrl = `market://details?id=${pkg}`;
    const webUrl = `https://play.google.com/store/apps/details?id=${pkg}`;
    try {
      const can = await Linking.canOpenURL(marketUrl);
      await Linking.openURL(can ? marketUrl : webUrl);
    } catch {
      Linking.openURL(webUrl);
    }
  };

  /* =========================
   * Actualización de app (simple + forceUpdate)
   * Regla:
   *  - NO mostrar si current >= latest y forceUpdate=false
   *  - Mostrar si current < latest
   *  - Mostrar obligatorio si forceUpdate=true
   * ========================= */

  // 👉 Ajustá este valor para cada build que generes
  const HARDCODED_VERSION_CODE = 21; // Debe coincidir con android.versionCode de tu app

  // Helper: intenta leer de expo-application, si no, usa el hardcode
  const getCurrentVersionCode = () => {
    const fromNative = toInt(Application?.nativeBuildVersion);
    if (fromNative > 0) return fromNative;
    return HARDCODED_VERSION_CODE;
  };

  const checkUpdate = async () => {
    try {
      console.log("[UpdateCheck] Iniciando checkUpdate…");

      const current = getCurrentVersionCode();

      console.log("[UpdateCheck] Snapshot:", {
        os: Platform.OS,
        appId: Application?.applicationId,
        nativeBuildVersion: Application?.nativeBuildVersion,
        current,
        alreadyPrompted: alreadyPromptedRef.current,
      });

      // Solo Android
      if (Platform.OS !== "android") {
        console.log("[UpdateCheck] Saliendo: no es Android.");
        return;
      }

      if (current <= 0) {
        console.log("[UpdateCheck] Saliendo: current inválido.", { current });
        return;
      }

      if (alreadyPromptedRef.current) {
        console.log(
          "[UpdateCheck] Saliendo: ya se mostró el alert en esta sesión."
        );
        return;
      }

      console.log("[UpdateCheck] current (versionCode instalado):", current);

      // 🔹 Usa SOLO estos 3 campos en /config/app
      const data: any = await readRemoteConfig(db);
      const latest = toInt(data?.latestAndroidVersionCode);
      const force = !!data?.forceUpdate;
      const msg =
        (typeof data?.message === "string" && data?.message.trim()) ||
        "Hay una actualización disponible en Play Store.";

      console.log("[UpdateCheck] Remote config normalizado:", {
        latestAndroidVersionCode: latest,
        forceUpdate: force,
        message: msg,
      });

      if (!force && (latest <= 0 || current <= 0)) {
        console.log(
          "[UpdateCheck] Saliendo: latest o current inválidos y forceUpdate=false.",
          { current, latest }
        );
        return;
      }

      console.log("[UpdateCheck] Comparaciones:", {
        "current<latest": current < latest,
        "current>=latest": current >= latest,
        forceUpdate: force,
      });

      // Regla: mostrar si hay versión nueva (current < latest) o si es obligatorio
      if (force || current < latest) {
        alreadyPromptedRef.current = true;

        const title = force
          ? "Actualización obligatoria"
          : "Actualización disponible";
        const currentLabel = String(current);
        const latestLabel = latest > 0 ? String(latest) : "—";
        const body =
          `Versión instalada: ${currentLabel}\n` +
          `Versión publicada: ${latestLabel}\n` +
          (force
            ? "Debés actualizar para continuar."
            : "Te recomendamos actualizar para obtener mejoras y correcciones.");

        console.log(
          "[UpdateCheck] Mostrando ALERT. Motivo:",
          force ? "forceUpdate=true" : "current<latest",
          { current, latest }
        );

        showAlert(
          title,
          `${msg}\n\n${body}`,
          force
            ? [{ text: "Abrir Play Store", onPress: goToStore }]
            : [
                { text: "Más tarde", style: "cancel" },
                { text: "Abrir Play Store", onPress: goToStore },
              ],
          { cancelable: !force }
        );
      } else {
        console.log(
          "[UpdateCheck] Sin alert: current >= latest y forceUpdate=false.",
          { current, latest }
        );
      }
    } catch (e: any) {
      console.log("[UpdateCheck] ERROR en checkUpdate:", e?.message || e);
    }
  };

  useEffect(() => {
    checkUpdate();
  }, []);

  useEffect(() => {
    if (String(externalQrParams.externalQr || "") !== "1") return;

    const fromParams = parseAsistenciaQrParams(externalQrParams);
    if (fromParams) setPendingExternalQr(fromParams);

    const pendingQr = getPendingExternalQr();
    if (!userData || !pendingQr) return;
    if (externalQrNavigationKey.current === pendingQr.key) return;
    if (!claimPendingExternalQrNavigation(pendingQr.key)) return;

    externalQrNavigationKey.current = pendingQr.key;
    router.replace({
      pathname: "/asistencia/asistencia",
      params: { externalQr: "1" },
    });
  }, [
    externalQrParams.externalQr,
    externalQrParams.qrS,
    externalQrParams.qrC,
    externalQrParams.qrT,
    externalQrParams.qrV,
    userData,
  ]);

  /* =========================
   * Login por DNI
   * ========================= */
  const findUser = async () => {
    const dni = (dniNumber || "").trim();
    if (!dni) {
      showAlert(
        "Revisemos el DNI",
        "Ingresá un número de DNI válido para continuar.",
      );
      return;
    }

    setLoading(true);
    try {
      const userDoc = await getByDni<LookupDoc>(usuariosCollection, dni, true);
      if (!userDoc) {
        showAlert(
          "No encontramos ese DNI",
          "Revisá el número ingresado. Si el problema continúa, comunicate con SiDCa.",
        );
        return;
      }

      // Guard sindical: una baja explícita tiene prioridad y no debe
      // convertirse en acceso sólo por la ausencia de una representación
      // operativa. Los usuarios legacy sin estos campos continúan igual.
      const estadoAfiliacion = normalizarEstadoAfiliacion(
        userDoc.estadoAfiliacion,
      );
      const bloqueoSindical =
        userDoc.afiliadoActivo === false ||
        estadoAfiliacion === "baja" ||
        estadoAfiliacion === "inactivo";

      if (bloqueoSindical) {
        const dniNormalizado = normalizarDni(dni);
        const counterSnap = await getDocFromServer(
          doc(db, "nuevoAfiliado_counters", dniNormalizado),
        );
        const counter = counterSnap.exists() ? counterSnap.data() : null;
        const estadoReafiliacion = normalizarEstadoAfiliacion(
          counter?.estadoReafiliacion,
        );

        if (estadoReafiliacion === "pendiente") {
          showAlert(
            "Solicitud de reafiliación en revisión",
            "Tu solicitud de reafiliación está siendo analizada por la Comisión del Sindicato.\n\nUna vez evaluada, se te informará el resultado.",
            [{ text: "ACEPTAR" }],
          );
          return;
        }

        if (estadoReafiliacion === "rechazada") {
          showAlert(
            "Solicitud de reafiliación",
            "Tu solicitud de reafiliación no fue aprobada.\n\nPara más información, comunicate con SiDCa.",
            [{ text: "ACEPTAR" }],
          );
          return;
        }

        if (estadoReafiliacion === "aprobada") {
          showAlert(
            "No pudimos validar tu situación de afiliación",
            "Comunicate con SiDCa para continuar.",
            [{ text: "ACEPTAR" }],
          );
          return;
        }

        showAlert(
          "Afiliación no activa",
          "Tu afiliación a SiDCa no se encuentra activa.\n\nSi deseas volver a afiliarte, podés realizar una nueva solicitud desde REGISTRARSE.",
          [{ text: "ACEPTAR" }],
        );
        return;
      }

      // nuevoAfiliado
      const nuevoAfiliadoCol = collection(db, "nuevoAfiliado");
      const af = await getByDni<LookupDoc>(nuevoAfiliadoCol, dni);

      // Resolver adherente/activo priorizando nuevoAfiliado y luego usuarios
      const adherenteRaw =
        (af?.adherente !== undefined ? af?.adherente : undefined) ??
        userDoc?.adherente ??
        false;

      const activoRaw =
        (af?.activo !== undefined ? af?.activo : undefined) ??
        (af?.estado !== undefined ? af?.estado : undefined) ??
        (userDoc?.activo !== undefined ? userDoc?.activo : undefined) ??
        (userDoc?.estado !== undefined ? userDoc?.estado : undefined) ??
        false;

      const esAdherente = toBool(adherenteRaw);
      const esActivo = esAdherente ? toBool(activoRaw ?? false) : true;

      // Extras desde "adherentes"
      const adherentesCol = collection(db, "adherentes");
      const adh = await getByDni<LookupDoc>(adherentesCol, dni);
      const motivo = adh?.motivo ?? null;
      const wspFromAdh =
        adh?.whatsapp ?? adh?.wsp ?? adh?.celular ?? adh?.telefono ?? null;
      const identidadUsuario = normalizarNombrePersona(userDoc);

      // Guardar en contexto
      setUserData({
        ...userDoc,
        apellido: identidadUsuario.apellido,
        nombre: identidadUsuario.nombre,
        nombreCompleto: identidadUsuario.nombreCompleto,
        dni,
        _afiliado: {
          adherente: esAdherente,
          activo: esActivo,
          motivo,
          whatsapp: wspFromAdh ?? null,
          _source: af
            ? "nuevoAfiliado+usuarios+adherentes"
            : "usuarios+adherentes",
          ...(af ?? {}),
        },
      });

      router.navigate("/home");
      setDniNumber("");
    } catch (error: any) {
      if (esErrorDeConexion(error)) {
        showAlert(
          "Sin conexión",
          "No se pudo conectar con el servidor. Verificá tu conexión a internet (WiFi o datos móviles) e intentá nuevamente."
        );
      } else {
        showAlert(
          "Ocurrió un inconveniente",
          String(error?.message || error),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDniChange = (text: string) => setDniNumber(text);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      "keyboardDidShow",
      () => setKeyboardVisible(true)
    );
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => setKeyboardVisible(false)
    );
    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);

  const openWspNumber = (urlMedia: string) => Linking.openURL(urlMedia);

  return (
    <>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#ffffff"
        translucent={false}
      />
      <ScrollView
        style={{ height: "100%", backgroundColor: "#091d24" }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View style={styles.container}>
          <View
            style={[
              styles.viewGetData,
              { height: isKeyboardVisible ? "100%" : "60%" },
            ]}
          >
            <ImageBackground
              source={require("../assets/logos/logo-01.png")}
              resizeMode="contain"
              style={styles.logoSignin}
            />
            <View style={styles.formContainer}>
              <Text style={{ fontSize: 20, color: "#ffffff" }}>
                Ingresar con tu DNI de Afiliado
              </Text>
              <TextInput
                style={styles.inputForm}
                placeholder="D.N.I."
                value={dniNumber}
                onChangeText={handleDniChange}
                keyboardType="numeric"
              />
              <TouchableOpacity
                style={styles.btnGetIn}
                activeOpacity={1}
                onPress={findUser}
              >
                {loading ? (
                  <ActivityIndicator size="large" color="#ffffff" />
                ) : (
                  <Text style={{ fontSize: 20, fontWeight: "500" }}>
                    INGRESAR
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            <ImageBackground
              style={styles.viewAfiliate}
              source={require("../assets/signinFotos/afiliate.png")}
              resizeMode="cover"
            >
              <TouchableOpacity
                style={styles.btnAfiliate}
                activeOpacity={1}
                onPress={() => router.navigate("/form-register/create-new-user")}
                disabled={loading}
              >
                <Text style={{ fontSize: 20, fontWeight: "500" }}>
                  REGISTRARSE
                </Text>
              </TouchableOpacity>
            </ImageBackground>

            {isKeyboardVisible === false ? (
              <View style={{ width: "80%", height: 40, marginTop: 20 }}>
                <TouchableOpacity
                  style={styles.btnWhatsApp}
                  activeOpacity={1}
                  onPress={() => openWspNumber("https://wa.me/5493832437803")}
                >
                  <Text style={{ fontSize: 18 }}>Soporte Técnico</Text>
                  <Image
                    style={{ width: 30, height: 30 }}
                    source={require("../assets/logos/whatsapp.png")}
                  />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {isKeyboardVisible === false ? (
            <>
              <ImageBackground
                source={require("../assets/signinFotos/radio_1.png")}
                resizeMode="cover"
                style={styles.viewRadio}
              >
                <Text
                  style={{
                    fontSize: 20,
                    color: "#ffffff",
                    fontWeight: "600",
                  }}
                >
                  Escuchar Radio SiDCa
                </Text>
                <TouchableOpacity
                  style={styles.radioBtn}
                  onPress={() =>
                    openSocialMedia(
                      "https://streaming.gostreaming.com.ar:10982/stream"
                    )
                  }
                >
                  <Text
                    style={{
                      fontSize: 18,
                      fontWeight: "bold",
                      marginRight: 10,
                    }}
                  >
                    PLAY FM 106.5
                  </Text>
                  <FontAwesome6 name="radio" size={24} color="black" />
                </TouchableOpacity>
              </ImageBackground>

              <View style={{ alignItems: "center", marginVertical: 10 }}>
                <Text
                  style={{
                    fontSize: 20,
                    color: "#ffffff",
                    fontWeight: "500",
                  }}
                >
                  ¡Síguenos en nuestras Redes Sociales!
                </Text>
              </View>

              <ImageBackground
                source={require("../assets/signinFotos/redes.png")}
                resizeMode="cover"
                style={styles.viewShowMedias}
              >
                <Text
                  style={{
                    position: "absolute",
                    bottom: 4,
                    alignSelf: "center",
                    color: "#e5e7eb",
                    fontSize: 11,
                  }}
                >
                  v{Application.nativeApplicationVersion ?? "?"}
                </Text>

                <TouchableOpacity
                  style={styles.mediasBtns}
                  onPress={() =>
                    openSocialMedia(
                      "https://youtube.com/@sidcacatamarca2424?si=dQTZ6oWZQLSizYLN"
                    )
                  }
                >
                  <Image
                    style={{ width: "100%", height: "100%" }}
                    source={require("../assets/logos/youtube.png")}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.mediasBtns}
                  onPress={() =>
                    openSocialMedia(
                      "https://www.facebook.com/profile.php?id=100058046356234"
                    )
                  }
                >
                  <Image
                    style={{ width: "100%", height: "100%" }}
                    source={require("../assets/logos/facebook1.png")}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.mediasBtns}
                  onPress={() =>
                    openSocialMedia("https://www.sidcagremio.com.ar")
                  }
                >
                  <Image
                    style={{ width: "122%", height: "122%" }}
                    source={require("../assets/logos/cromo1.png")}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.mediasBtns}
                  onPress={() =>
                    openSocialMedia(
                      "https://www.instagram.com/sidcagremio?igsh=N2Q4aGkzN3lhbzRl"
                    )
                  }
                >
                  <Image
                    style={{ width: "100%", height: "100%" }}
                    source={require("../assets/logos/instagram.png")}
                  />
                </TouchableOpacity>
              </ImageBackground>
            </>
          ) : null}
        </View>
      </ScrollView>
      <AlertPortal />
    </>
  );
}
