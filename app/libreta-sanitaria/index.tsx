import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StatusBar, Text, TextInput, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { AntDesign, MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSidcaAlert } from "../../components/SidcaAlert";
import { SidcaContext } from "../_layout";
import { normalizarNombrePersona } from "../../src/utils/personName";
import styles from "../../styles/libreta-sanitaria/libreta-sanitaria-styles";
import {
  calcularResumenRegla,
  calcularDiasCorridos,
  crearRegistroLocal,
  distribuirDiasPorAnio,
  formatFechaArgentina,
  parseFechaArgentina,
  periodosSeSuperponen,
  RegistroLicencia,
  MovimientoAuditoria,
  ESCRITURA_REMOTA_HABILITADA,
} from "../../services/libretaSanitaria";
import {
  CATALOGO_LIBRETA_SANITARIA,
  etiquetaUnidad,
  reglaNormativaPorId,
} from "../../services/libretaSanitariaNormativa";

const anioActual = new Date().getFullYear();

const formatearFechaInput = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

export default function LibretaSanitaria() {
  const { userData } = useContext(SidcaContext);
  const { showAlert, AlertPortal } = useSidcaAlert();
  const scrollRef = useRef<ScrollView>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [registros, setRegistros] = useState<RegistroLicencia[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoAuditoria[]>([]);
  const [registroAbierto, setRegistroAbierto] = useState<string | null>(null);
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [numeroCertificado, setNumeroCertificado] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reglaId, setReglaId] = useState("art16");
  const [cantidad, setCantidad] = useState("");
  const [articleOptionsVisible, setArticleOptionsVisible] = useState(false);

  const sessionKey = String(userData?.dni || userData?._docId || "").trim();
  const nombrePrimer = useMemo(() => {
    if (!userData) return "";
    const identidad = normalizarNombrePersona(userData);
    const nombre = String(identidad.nombre || "").trim();
    return nombre ? nombre.split(/\s+/)[0] : "";
  }, [userData]);
  const reglaSeleccionada = useMemo(() => reglaNormativaPorId(reglaId), [reglaId]);
  const registrosPorAnio = useMemo(() => {
    const agrupados = new Map<number, RegistroLicencia[]>();
    registros.forEach((registro) => {
      const anio = Number(registro.fechaInicio.slice(0, 4));
      const delAnio = agrupados.get(anio) || [];
      delAnio.push(registro);
      agrupados.set(anio, delAnio);
    });
    agrupados.forEach((delAnio) => {
      delAnio.sort((a, b) => {
        const porFecha = b.fechaInicio.localeCompare(a.fechaInicio);
        return porFecha || b.creadoEn.localeCompare(a.creadoEn);
      });
    });
    const anios = Array.from(agrupados.keys()).filter((anio) => anio === anioActual || (agrupados.get(anio)?.length || 0) > 0);
    if (!anios.includes(anioActual)) anios.push(anioActual);
    anios.sort((a, b) => b - a);
    return { agrupados, anios };
  }, [registros]);

  useEffect(() => {
    setRegistros([]);
    setMovimientos([]);
    setRegistroAbierto(null);
    setEditingId(null);
    setFechaInicio("");
    setFechaFin("");
    setNumeroCertificado("");
    setObservaciones("");
    setFormVisible(false);
    setReglaId("art16");
    setCantidad("");
    setArticleOptionsVisible(false);
  }, [sessionKey]);

  const limpiarFormulario = () => {
    setFechaInicio("");
    setFechaFin("");
    setNumeroCertificado("");
    setObservaciones("");
    setEditingId(null);
    setReglaId("art16");
    setCantidad("");
    setArticleOptionsVisible(false);
  };

  const cerrarFormulario = () => {
    limpiarFormulario();
    setFormVisible(false);
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/links/short-links");
  };

  const guardarLicencia = () => {
    const inicio = parseFechaArgentina(fechaInicio);
    const fin = parseFechaArgentina(fechaFin);
    if (!inicio || !fin) {
      showAlert("Fechas no válidas", "Ingresá las fechas con formato DD/MM/AAAA y verificá que existan.", [{ text: "ACEPTAR" }]);
      return;
    }
    if (fin < inicio) {
      showAlert("Período no válido", "La fecha de finalización debe ser igual o posterior a la fecha de inicio.", [{ text: "ACEPTAR" }]);
      return;
    }
    const cantidadCalculada = calcularDiasCorridos(inicio, fin);
    const cantidadDeclarada = reglaSeleccionada.unidad === "dias_corridos" ? cantidadCalculada : Number(cantidad);
    if (!Number.isInteger(cantidadDeclarada) || cantidadDeclarada <= 0) {
      showAlert("Cantidad no válida", `Ingresá una cantidad positiva de ${etiquetaUnidad(reglaSeleccionada.unidad)}.`, [{ text: "ACEPTAR" }]);
      return;
    }
    if (reglaSeleccionada.limitePorEvento !== undefined && cantidadDeclarada > reglaSeleccionada.limitePorEvento) {
      showAlert("Cantidad superior al límite", `Este artículo permite hasta ${reglaSeleccionada.limitePorEvento} ${etiquetaUnidad(reglaSeleccionada.unidad)} por evento.`, [{ text: "ACEPTAR" }]);
      return;
    }

    const conflicto = registros.some((registro) => {
      if (registro.id === editingId || registro.estado === "anulada" || registro.reglaId !== reglaSeleccionada.id) return false;
      const mismoPeriodo = inicio === registro.fechaInicio && fin === registro.fechaFin;
      const ausenciaIncompatible = ["dias_corridos", "dias_habiles", "dias_laborables"].includes(reglaSeleccionada.unidad);
      return ausenciaIncompatible
        ? periodosSeSuperponen(inicio, fin, registro.fechaInicio, registro.fechaFin)
        : mismoPeriodo;
    });
    if (conflicto) {
      showAlert("Período superpuesto", "Ya existe una licencia declarada que se superpone con esas fechas.", [{ text: "ACEPTAR" }]);
      return;
    }

    const nuevo = crearRegistroLocal({ regla: reglaSeleccionada, fechaInicio: inicio, fechaFin: fin, cantidad: cantidadDeclarada, numeroCertificado, observaciones });
    if (editingId) {
      const anterior = registros.find((registro) => registro.id === editingId);
      setRegistros((actuales) => actuales.map((registro) => registro.id === editingId ? { ...nuevo, id: registro.id, estado: "rectificada" } : registro));
      if (anterior) {
        setMovimientos((actuales) => [...actuales, { id: `local-mov-${Date.now()}`, registroId: anterior.id, accion: "rectificada", fecha: new Date().toISOString(), datosAnteriores: anterior, datosNuevos: nuevo }]);
      }
      showAlert("Rectificación registrada", "La corrección quedó aplicada en esta sesión de prueba.", [{ text: "ACEPTAR" }]);
    } else {
      setRegistros((actuales) => [nuevo, ...actuales]);
      setMovimientos((actuales) => [...actuales, { id: `local-mov-${Date.now()}`, registroId: nuevo.id, accion: "creada", fecha: new Date().toISOString(), datosNuevos: nuevo }]);
      showAlert("Licencia registrada", "El registro quedó disponible en esta sesión de prueba.", [{ text: "ACEPTAR" }]);
    }
    limpiarFormulario();
    setFormVisible(false);
  };

  const rectificar = (registro: RegistroLicencia) => {
    setEditingId(registro.id);
    setFechaInicio(formatFechaArgentina(registro.fechaInicio));
    setFechaFin(formatFechaArgentina(registro.fechaFin));
    setReglaId(registro.reglaId || "art16");
    setCantidad(registro.unidad === "dias_corridos" ? "" : String(registro.cantidad || ""));
    setNumeroCertificado(registro.numeroCertificado || "");
    setObservaciones(registro.observaciones || "");
    setFormVisible(true);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const anular = (registro: RegistroLicencia) => {
    showAlert("Anular licencia", "La licencia dejará de contabilizarse en el resumen de esta sesión.", [
      { text: "CANCELAR", style: "cancel" },
      {
        text: "ANULAR",
        style: "destructive",
        onPress: () => {
          const actualizado = { ...registro, estado: "anulada" as const, actualizadoEn: new Date().toISOString() };
          setRegistros((actuales) => actuales.map((actual) => actual.id === registro.id ? actualizado : actual));
          setMovimientos((actuales) => [...actuales, { id: `local-mov-${Date.now()}`, registroId: registro.id, accion: "anulada", fecha: new Date().toISOString(), datosAnteriores: registro, datosNuevos: actualizado }]);
        },
      },
    ]);
  };

  const renderFormulario = () => (
    <>
      {editingId && <Text style={styles.sectionTitle}>Rectificar licencia</Text>}
      <View style={styles.licenseFormCard}>
        <Text style={styles.cardTitle}>{reglaSeleccionada.nombre}</Text>
        <Text style={styles.muted}>Artículo {reglaSeleccionada.articulo} · unidad: {etiquetaUnidad(reglaSeleccionada.unidad)}.</Text>
        {!ESCRITURA_REMOTA_HABILITADA && <Text style={styles.temporaryNotice}>Esta es una versión de prueba. Las licencias que registres todavía no se guardan de forma permanente.</Text>}
        <Text style={styles.inputLabel}>Artículo de licencia</Text>
        <TouchableOpacity style={styles.articleSelector} onPress={() => setArticleOptionsVisible((visible) => !visible)} accessibilityRole="button">
          <Text style={styles.articleSelectorText}>Art. {reglaSeleccionada.articulo} — {reglaSeleccionada.nombre}</Text>
          <MaterialCommunityIcons name={articleOptionsVisible ? "chevron-up" : "chevron-down"} size={22} color="#17242a" />
        </TouchableOpacity>
        {articleOptionsVisible && (
          <View style={styles.articleOptionsCard}>
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {CATALOGO_LIBRETA_SANITARIA.map((regla) => (
                <TouchableOpacity key={regla.id} style={styles.articleOption} onPress={() => { setReglaId(regla.id); setCantidad(""); setArticleOptionsVisible(false); }}>
                  <Text style={styles.articleOptionText}>Art. {regla.articulo} — {regla.nombre}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
        <View style={styles.ruleCard}>
          <Text style={styles.ruleTitle}>{reglaSeleccionada.nombre}</Text>
          <Text style={styles.ruleText}>Cómputo: {etiquetaUnidad(reglaSeleccionada.unidad)} · período: {reglaSeleccionada.periodo.replace("_", " ")}.</Text>
          <Text style={styles.ruleText}>Cupo: {reglaSeleccionada.cupo === undefined ? "régimen especial" : `${reglaSeleccionada.cupo} ${etiquetaUnidad(reglaSeleccionada.unidad)}`} · goce: {reglaSeleccionada.goceHaberes}.</Text>
          <Text style={styles.ruleText}>{reglaSeleccionada.reglaDescripcion}</Text>
          {reglaSeleccionada.condiciones.map((condicion) => <Text style={styles.ruleText} key={condicion}>• {condicion}</Text>)}
        </View>
        <Text style={styles.inputLabel}>Fecha de inicio</Text>
        <TextInput value={fechaInicio} onChangeText={(value) => setFechaInicio(formatearFechaInput(value))} placeholder="DD/MM/AAAA" placeholderTextColor="#6b7280" keyboardType="numeric" style={styles.input} maxLength={10} />
        <Text style={styles.inputLabel}>Fecha de finalización</Text>
        <TextInput value={fechaFin} onChangeText={(value) => setFechaFin(formatearFechaInput(value))} placeholder="DD/MM/AAAA" placeholderTextColor="#6b7280" keyboardType="numeric" style={styles.input} maxLength={10} />
        {reglaSeleccionada.unidad === "dias_corridos" ? (
          <>
            <Text style={styles.inputLabel}>Cantidad utilizada</Text>
            <Text style={styles.readOnlyField}>{fechaInicio && fechaFin && parseFechaArgentina(fechaInicio) && parseFechaArgentina(fechaFin) && parseFechaArgentina(fechaFin)! >= parseFechaArgentina(fechaInicio)! ? `${calcularDiasCorridos(parseFechaArgentina(fechaInicio)!, parseFechaArgentina(fechaFin)!)} días corridos calculados` : "Se calculará al completar las fechas"}</Text>
          </>
        ) : (
          <>
            <Text style={styles.inputLabel}>Cantidad utilizada ({etiquetaUnidad(reglaSeleccionada.unidad)})</Text>
            <TextInput value={cantidad} onChangeText={(value) => setCantidad(value.replace(/\D/g, ""))} placeholder="Ingresá una cantidad entera" placeholderTextColor="#6b7280" keyboardType="numeric" style={styles.input} />
            <Text style={styles.formHint}>Para días hábiles/laborables se declara la cantidad manualmente; no se descuentan feriados automáticamente.</Text>
          </>
        )}
        <Text style={styles.inputLabel}>Número de certificado (opcional)</Text>
        <TextInput value={numeroCertificado} onChangeText={setNumeroCertificado} placeholderTextColor="#6b7280" style={styles.input} maxLength={80} />
        <Text style={styles.inputLabel}>Observaciones (opcional)</Text>
        <TextInput value={observaciones} onChangeText={setObservaciones} placeholderTextColor="#6b7280" style={[styles.input, { minHeight: 80, textAlignVertical: "top", paddingTop: 10 }]} multiline maxLength={500} />
        <Text style={styles.formHint}>No se solicitan diagnósticos ni historias clínicas. {reglaSeleccionada.unidad === "dias_corridos" ? "Los días se calculan de forma inclusiva." : "La cantidad se registra según la unidad de este artículo."}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={guardarLicencia}><Text style={styles.buttonText}>{editingId ? "Guardar rectificación" : "Registrar licencia"}</Text></TouchableOpacity>
        {editingId && <TouchableOpacity style={styles.secondaryButton} onPress={limpiarFormulario}><Text style={styles.secondaryButtonText}>Cancelar rectificación</Text></TouchableOpacity>}
      </View>
    </>
  );

  const renderHistorial = () => (
    <>
      <Text style={styles.historySectionTitle}>Mi historial</Text>
      {movimientos.length > 0 && <Text style={styles.formHint}>Trazabilidad en sesión: {movimientos.length} movimiento(s) registrado(s).</Text>}
      {registrosPorAnio.anios.map((anio) => {
        const registrosDelAnio = registrosPorAnio.agrupados.get(anio) || [];
        return (
          <View key={anio}>
            {registrosDelAnio.length === 0 ? (
              <Text style={styles.empty}>Todavía no registraste licencias en tu libreta.</Text>
            ) : (
              <>
                {registrosDelAnio.map((registro) => {
                  const abierto = registroAbierto === registro.id;
                  const regla = reglaNormativaPorId(registro.reglaId || "art16");
                  const resumenRegla = calcularResumenRegla(registros, regla, anio);
                  const porAnio = registro.unidad === "dias_corridos" ? distribuirDiasPorAnio(registro.fechaInicio, registro.fechaFin) : {};
                  return (
                    <View style={styles.record} key={registro.id}>
                      <Text style={styles.recordTitle}>{regla.nombre} · Artículo {regla.articulo}</Text>
                      <Text style={styles.recordText}>{formatFechaArgentina(registro.fechaInicio)} al {formatFechaArgentina(registro.fechaFin)}</Text>
                      <TouchableOpacity style={styles.recordSummaryRow} onPress={() => setRegistroAbierto(abierto ? null : registro.id)} accessibilityRole="button" accessibilityLabel={`${abierto ? "Ocultar" : "Ver"} detalle de licencia`}>
                        <Text style={styles.recordText}>{registro.cantidad} {etiquetaUnidad(registro.unidad)} · Estado: {registro.estado}</Text>
                        <MaterialCommunityIcons name={abierto ? "chevron-up" : "chevron-down"} size={22} color="#075a83" />
                      </TouchableOpacity>
                      {abierto && <View style={styles.detailBox}>
                        <Text style={styles.recordText}>Período: {formatFechaArgentina(registro.fechaInicio)} al {formatFechaArgentina(registro.fechaFin)}.</Text>
                        <Text style={styles.recordText}>Cantidad utilizada: <Text style={styles.bold}>{registro.cantidad} {etiquetaUnidad(registro.unidad)}</Text>.</Text>
                        {Object.entries(porAnio).map(([anioDetalle, dias]) => <Text style={styles.recordText} key={anioDetalle}>{anioDetalle}: {dias} día(s) corridos.</Text>)}
                        {resumenRegla.disponibles === null ? (
                          <Text style={styles.ruleWarning}>Consumo registrado: {resumenRegla.utilizados} {etiquetaUnidad(regla.unidad)}. Saldo pendiente de validación normativa.</Text>
                        ) : (
                          <>
                            <Text style={styles.recordText}>Total utilizado en {anio}: <Text style={styles.bold}>{resumenRegla.utilizados}</Text> {etiquetaUnidad(regla.unidad)}.</Text>
                            <Text style={styles.recordText}>Cupo normativo: <Text style={styles.bold}>{regla.cupo}</Text> {etiquetaUnidad(regla.unidad)}.</Text>
                            <Text style={styles.recordText}>Disponibles estimados: <Text style={styles.bold}>{resumenRegla.disponibles}</Text> {etiquetaUnidad(regla.unidad)}.</Text>
                            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, (resumenRegla.utilizados / (regla.cupo || 1)) * 100)}%` }]} /></View>
                          </>
                        )}
                        <Text style={styles.ruleText}>{regla.reglaDescripcion}</Text>
                        {registro.estado !== "anulada" && <View style={styles.recordActions}>
                          <TouchableOpacity style={styles.smallButton} onPress={() => rectificar(registro)}><Text style={styles.smallButtonText}>Rectificar</Text></TouchableOpacity>
                          <TouchableOpacity style={styles.smallButton} onPress={() => anular(registro)}><Text style={styles.smallButtonText}>Anular</Text></TouchableOpacity>
                        </View>}
                      </View>}
                    </View>
                  );
                })}
              </>
            )}
          </View>
        );
      })}
    </>
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <AntDesign name="back" size={24} color="#000000" />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
      </View>
      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.welcomeCard}>
          <Text style={styles.welcomeTitle}>{nombrePrimer ? `Hola, ${nombrePrimer} 👋` : "Hola 👋"}</Text>
          <Text style={styles.welcomeLead}>Bienvenido a tu Libreta Sanitaria Digital.</Text>
          <Text style={styles.welcomeText}>Esta herramienta te permite registrar tus licencias docentes, consultar tu historial y conocer de manera estimada cuántos días utilizaste y cuántos tenés disponibles.</Text>
        </View>
        <View style={styles.infoNotice}>
          <View style={styles.infoNoticeHeading}>
            <MaterialCommunityIcons name="information-outline" size={22} color="#9A6500" />
            <Text style={styles.infoNoticeTitle}>Atención</Text>
          </View>
          <Text style={styles.infoNoticeText}>Esta Libreta Sanitaria es una herramienta de consulta y seguimiento personal. Los días utilizados y disponibles son estimados, ya que se calculan a partir de las licencias que registrás.</Text>
          <Text style={styles.infoNoticeText}>La información puede diferir de los registros oficiales y no reemplaza la documentación ni las decisiones de la autoridad competente.</Text>
        </View>
        <Text style={styles.sectionTitle}>Nueva licencia</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => setFormVisible((visible) => !visible)}>
          <Text style={styles.buttonText}>{formVisible ? "Cerrar nueva licencia" : "Nueva licencia"}</Text>
        </TouchableOpacity>
        <View style={styles.historyCard}>{renderHistorial()}</View>
      </ScrollView>
      <Modal visible={formVisible} animationType="slide" onRequestClose={cerrarFormulario} statusBarTranslucent={false}>
        <SafeAreaView style={styles.licenseModalSafeArea} edges={["top", "bottom"]}>
          <KeyboardAvoidingView style={styles.licenseModal} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <StatusBar barStyle="dark-content" backgroundColor="#FEA200" />
            <View style={styles.licenseModalSurface}>
              <View style={styles.licenseModalHeader}>
                <Text style={styles.licenseModalTitle}>Nueva licencia</Text>
                <TouchableOpacity style={styles.closeModalButton} onPress={cerrarFormulario} accessibilityRole="button" accessibilityLabel="Cerrar nueva licencia">
                  <MaterialCommunityIcons name="close" size={27} color="#17242a" />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.licenseModalScroll} contentContainerStyle={styles.licenseModalContent} keyboardShouldPersistTaps="handled">
                {renderFormulario()}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      <AlertPortal />
    </View>
  );
}
