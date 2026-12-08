import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AntDesign, MaterialCommunityIcons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { collection, getDocs, getFirestore, query, where } from "firebase/firestore";
import { firebaseconn } from "@/constants/FirebaseConn";
import MapaDepartamentos from "../../components/delegados/MapaDepartamentos";
import libretaStyles from "../../styles/libreta-sanitaria/libreta-sanitaria-styles";
import styles from "../../styles/delegados-departamentales/delegados-departamentales-styles";

type DelegadoDepartamental = {
  id: string;
  departamento: string;
  apellido: string;
  nombre: string;
  cargo: string;
  fotoUrl: string;
  whatsapp: string;
  email: string;
  sede: string;
  horarioAtencion: string;
  activo: boolean;
  orden: number;
};

const DEPARTAMENTOS = [
  "Ambato",
  "Ancasti",
  "Andalgalá",
  "Antofagasta de la Sierra",
  "Belén",
  "Capayán",
  "Capital",
  "El Alto",
  "Fray Mamerto Esquiú",
  "La Paz",
  "Paclín",
  "Pomán",
  "Santa María",
  "Santa Rosa",
  "Tinogasta",
  "Valle Viejo",
].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));

const OPCIONES_DEPARTAMENTO = ["Todos los departamentos", ...DEPARTAMENTOS];

const normalizarTexto = (value: unknown) => String(value ?? "").trim();

const claveDepartamento = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const leerDelegado = (id: string, data: Record<string, unknown>): DelegadoDepartamental => ({
  id,
  departamento: normalizarTexto(data.departamento),
  apellido: normalizarTexto(data.apellido),
  nombre: normalizarTexto(data.nombre),
  cargo: normalizarTexto(data.cargo),
  fotoUrl: normalizarTexto(data.fotoUrl),
  whatsapp: normalizarTexto(data.whatsapp),
  email: normalizarTexto(data.email),
  sede: normalizarTexto(data.sede),
  horarioAtencion: normalizarTexto(data.horarioAtencion),
  activo: data.activo === true,
  orden: Number.isFinite(Number(data.orden)) ? Number(data.orden) : Number.MAX_SAFE_INTEGER,
});

const nombreCompleto = (delegado: DelegadoDepartamental) =>
  [delegado.apellido, delegado.nombre].filter(Boolean).join(" ");

const abrirWhatsApp = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (!digits) return;
  Linking.openURL(`https://wa.me/${digits}`).catch(() => undefined);
};

function DelegadoCard({ delegado }: { delegado: DelegadoDepartamental }) {
  const [fotoConError, setFotoConError] = useState(false);
  const nombre = nombreCompleto(delegado) || "Representante departamental";

  return (
    <View style={styles.card}>
      {delegado.fotoUrl && !fotoConError ? (
        <Image
          source={{ uri: delegado.fotoUrl }}
          style={styles.photo}
          resizeMode="cover"
          onError={() => setFotoConError(true)}
        />
      ) : (
        <View style={styles.fallbackPhoto}>
          <MaterialCommunityIcons name="account" size={52} color="#0B3545" />
        </View>
      )}

      <Text style={styles.name}>{nombre}</Text>
      {delegado.departamento ? (
        <Text style={styles.department}>{delegado.departamento}</Text>
      ) : null}
      {delegado.cargo ? <Text style={styles.cargo}>{delegado.cargo}</Text> : null}

      {delegado.email ? (
        <TouchableOpacity
          style={styles.detailRow}
          onPress={() => Linking.openURL(`mailto:${delegado.email}`).catch(() => undefined)}
          accessibilityRole="button"
          accessibilityLabel={`Enviar correo a ${delegado.email}`}
        >
          <MaterialCommunityIcons name="email-outline" size={21} color="#0B3545" />
          <Text style={styles.detailText}>{delegado.email}</Text>
        </TouchableOpacity>
      ) : null}

      {delegado.sede ? (
        <View style={styles.detailRow}>
          <MaterialCommunityIcons name="map-marker-outline" size={21} color="#0B3545" />
          <Text style={styles.detailText}>{delegado.sede}</Text>
        </View>
      ) : null}

      {delegado.horarioAtencion ? (
        <View style={styles.detailRow}>
          <MaterialCommunityIcons name="clock-outline" size={21} color="#0B3545" />
          <Text style={styles.detailText}>{delegado.horarioAtencion}</Text>
        </View>
      ) : null}

      {delegado.whatsapp ? (
        <TouchableOpacity
          style={styles.whatsappButton}
          onPress={() => abrirWhatsApp(delegado.whatsapp)}
          accessibilityRole="button"
          accessibilityLabel={`Contactar por WhatsApp a ${nombre}`}
        >
          <MaterialCommunityIcons name="whatsapp" size={22} color="#0B3545" />
          <Text style={styles.whatsappText}>Contactar por WhatsApp</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default function DelegadosDepartamentales() {
  const [delegados, setDelegados] = useState<DelegadoDepartamental[]>([]);
  const [departamento, setDepartamento] = useState("Todos los departamentos");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const [tarjetasOffsetY, setTarjetasOffsetY] = useState(0);

  useEffect(() => {
    let cancelado = false;

    const cargarDelegados = async () => {
      setCargando(true);
      setError(false);
      try {
        const db = getFirestore(firebaseconn);
        const snapshot = await getDocs(
          query(collection(db, "delegados_departamentales"), where("activo", "==", true)),
        );
        if (cancelado) return;

        const activos = snapshot.docs
          .map((doc) => leerDelegado(doc.id, doc.data() as Record<string, unknown>))
          .filter((delegado) => delegado.activo)
          .sort((a, b) => {
            const porOrden = a.orden - b.orden;
            if (porOrden !== 0) return porOrden;
            return nombreCompleto(a).localeCompare(nombreCompleto(b), "es", { sensitivity: "base" });
          });

        setDelegados(activos);
      } catch {
        if (!cancelado) setError(true);
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    void cargarDelegados();
    return () => {
      cancelado = true;
    };
  }, [intento]);

  const delegadosFiltrados = useMemo(() => {
    if (departamento === "Todos los departamentos") return [];
    const seleccionado = claveDepartamento(departamento);
    return delegados.filter((delegado) => claveDepartamento(delegado.departamento) === seleccionado);
  }, [departamento, delegados]);

  const seleccionarDepartamento = useCallback(
    (value: string) => {
      setDepartamento(value);
      if (value === "Todos los departamentos") return;

      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          y: Math.max(0, tarjetasOffsetY - 12),
          animated: true,
        });
      });
    },
    [tarjetasOffsetY],
  );

  const ocultarTarjetas = useCallback(() => {
    if (departamento !== "Todos los departamentos") {
      setDepartamento("Todos los departamentos");
    }
  }, [departamento]);

  const departamentosConRepresentantes = useMemo(
    () => new Set(delegados.map((delegado) => claveDepartamento(delegado.departamento))),
    [delegados],
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/home");
  }, []);

  return (
    <SafeAreaView style={libretaStyles.screen} edges={["top"]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
      <View style={libretaStyles.header}>
        <TouchableOpacity
          style={libretaStyles.backButton}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <AntDesign name="back" size={24} color="#000000" />
          <Text style={libretaStyles.backText}>Volver</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title} onPress={ocultarTarjetas}>Representantes Departamentales</Text>
        <Text style={styles.subtitle} onPress={ocultarTarjetas}>
          Conocé a nuestros representantes sindicales y contactate con ellos en cada departamento de la provincia de Catamarca.
        </Text>

        <Text style={styles.selectorLabel}>Departamento</Text>
        <View style={styles.selector}>
          <Picker
            selectedValue={departamento}
            onValueChange={(value) => seleccionarDepartamento(String(value))}
            style={{ color: "#17242a" }}
            dropdownIconColor="#17242a"
          >
            {OPCIONES_DEPARTAMENTO.map((opcion) => (
              <Picker.Item key={opcion} label={opcion} value={opcion} color="#17242a" />
            ))}
          </Picker>
        </View>

        <MapaDepartamentos
          activos={departamentosConRepresentantes}
          seleccionado={departamento}
          onSelect={seleccionarDepartamento}
          onOutsidePress={ocultarTarjetas}
        />

        <View onLayout={(event) => setTarjetasOffsetY(event.nativeEvent.layout.y)}>
          {cargando ? (
            <View>
              <ActivityIndicator size="small" color="#FEA200" />
              <Text style={styles.status}>Cargando representantes…</Text>
            </View>
          ) : error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>No pudimos cargar los representantes. Revisá tu conexión e intentá nuevamente.</Text>
              <TouchableOpacity style={styles.retryButton} onPress={() => setIntento((value) => value + 1)}>
                <Text style={styles.retryText}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          ) : departamento === "Todos los departamentos" ? null : delegadosFiltrados.length === 0 ? (
            <Text style={styles.status}>
              No hay representantes activos para {departamento}. Próximamente actualizaremos la información.
            </Text>
          ) : (
            <>
              <Text style={styles.cardsTitle}>Representantes de {departamento}</Text>
              {delegadosFiltrados.map((delegado) => (
                <DelegadoCard key={delegado.id} delegado={delegado} />
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
