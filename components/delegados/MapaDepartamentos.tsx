import React, { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import {
  CATAMARCA_DEPARTAMENTOS,
  CATAMARCA_VIEWBOX,
} from "../../data/maps/catamarcaDepartamentos";
import styles from "../../styles/delegados-departamentales/delegados-departamentales-styles";

type MapaDepartamentosProps = {
  activos: Set<string>;
  seleccionado: string;
  onSelect: (departamento: string) => void;
  onOutsidePress?: () => void;
};

const claveDepartamento = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const etiquetaCorta = (nombre: string) => {
  if (nombre === "Antofagasta de la Sierra") return "Antofagasta";
  if (nombre === "Fray Mamerto Esquiú") return "Fray M. Esquiú";
  return nombre;
};

const ajustesEtiqueta: Record<string, { dx: number; dy: number; size: number }> = {
  Capital: { dx: -8, dy: 20, size: 17 },
  "Valle Viejo": { dx: 14, dy: 20, size: 17 },
  "Fray Mamerto Esquiú": { dx: 0, dy: 18, size: 15 },
  Paclín: { dx: 9, dy: 18, size: 17 },
  "Santa Rosa": { dx: -8, dy: 18, size: 17 },
};

export default function MapaDepartamentos({
  activos,
  seleccionado,
  onSelect,
  onOutsidePress,
}: MapaDepartamentosProps) {
  const html = useMemo(() => {
    const activosJson = JSON.stringify(Array.from(activos));
    const seleccionadoJson = JSON.stringify(
      seleccionado === "Todos los departamentos" ? "" : claveDepartamento(seleccionado),
    );
    const paths = CATAMARCA_DEPARTAMENTOS.map((departamento) => {
      const key = claveDepartamento(departamento.nombre);
      const label = etiquetaCorta(departamento.nombre);
      const ajuste = ajustesEtiqueta[departamento.nombre] || { dx: 0, dy: 22, size: 18 };
      const labelX = departamento.centroid.x + ajuste.dx;
      const labelY = Math.min(departamento.centroid.y + ajuste.dy, CATAMARCA_VIEWBOX.height - 14);
      return `
        <path class="department" data-key="${key}" data-name="${departamento.nombre}" d="${departamento.path}" />
        <text class="label" data-key="${key}" x="${labelX}" y="${labelY}" style="font-size:${ajuste.size}px">${label}</text>
        <g class="marker" data-key="${key}" data-name="${departamento.nombre}" transform="translate(${departamento.centroid.x} ${departamento.centroid.y})">
          <path class="marker-pin" d="M0,-15 C-8,-15 -12,-10 -12,-4 C-12,3 -5,8 0,15 C5,8 12,3 12,-4 C12,-10 8,-15 0,-15 Z" />
          <circle class="marker-head" cx="0" cy="-6" r="3" />
          <path class="marker-body" d="M-6,5 C-5,0 -3,-2 0,-2 C3,-2 5,0 6,5 Z" />
        </g>`;
    }).join("");

    return `<!doctype html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
          <style>
            html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
            svg { display: block; width: 100%; height: 100%; }
            .department { fill: #5E7480; stroke: #17242A; stroke-width: 1.5; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
            .department.active { fill: #FFE0A0; }
            .department.selected { stroke: #17242A; stroke-width: 3.5; }
            .department.active.selected { fill: #FFF4D6; }
            .label { fill: #ffffff; font-family: sans-serif; font-size: 18px; font-weight: 600; text-anchor: middle; dominant-baseline: middle; pointer-events: none; paint-order: stroke; stroke: #17242A; stroke-width: 3px; stroke-linejoin: round; }
            .label.active { fill: #17242A; stroke: rgba(255,255,255,.85); }
            .label.selected { stroke: #17242A; stroke-width: 3.5px; }
            .label.active.selected { fill: #17242A; stroke: #ffffff; }
            .marker { display: none; pointer-events: auto; cursor: pointer; }
            .marker.visible { display: block; }
            .marker-pin { fill: #0B3545; stroke: #ffffff; stroke-width: 1.2; vector-effect: non-scaling-stroke; }
            .marker-head, .marker-body { fill: #ffffff; pointer-events: none; }
          </style>
        </head>
        <body>
          <svg viewBox="0 0 ${CATAMARCA_VIEWBOX.width} ${CATAMARCA_VIEWBOX.height}" preserveAspectRatio="xMidYMid meet" aria-label="Mapa de departamentos de Catamarca">
            ${paths}
          </svg>
          <script>
            const activos = new Set(${activosJson});
            const seleccionado = ${seleccionadoJson};
            const departamentos = document.querySelectorAll('.department');
            const labels = document.querySelectorAll('.label');
            const markers = document.querySelectorAll('.marker');
            function render() {
              departamentos.forEach((element) => {
                const key = element.dataset.key;
                element.classList.toggle('active', activos.has(key));
                element.classList.toggle('selected', seleccionado === key);
              });
              labels.forEach((element) => {
                const key = element.dataset.key;
                element.classList.toggle('active', activos.has(key));
                element.classList.toggle('selected', seleccionado === element.dataset.key);
              });
              markers.forEach((element) => {
                const key = element.dataset.key;
                const visible = activos.has(key);
                element.classList.toggle('visible', visible);
                element.classList.toggle('selected', seleccionado === key);
              });
            }
            document.querySelectorAll('.department, .marker').forEach((element) => {
              element.addEventListener('click', () => {
                window.ReactNativeWebView.postMessage(JSON.stringify({ departamento: element.dataset.name }));
              });
            });
            render();
          </script>
        </body>
      </html>`;
  }, [activos, seleccionado]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { departamento?: unknown };
      if (typeof payload.departamento === "string" && payload.departamento.trim()) {
        onSelect(payload.departamento);
      }
    } catch {
      // El mapa sólo envía mensajes internos con un departamento válido.
    }
  };

  return (
    <View style={styles.mapCard}>
      <View style={styles.mapHeading}>
        <View>
          <Text style={styles.mapTitle}>Mapa de Catamarca</Text>
          <Text style={styles.mapHint}>Representantes activos por departamento</Text>
          <Text style={styles.mapInstruction}>Tocá el departamento para conocer a tu delegado.</Text>
        </View>
      </View>
      <WebView
        source={{ html }}
        originWhitelist={["*"]}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        style={styles.mapWebView}
        onMessage={handleMessage}
      />
      <Pressable onPress={onOutsidePress}>
        <View style={styles.mapLegend}>
          <View style={styles.legendItem}>
            <View style={[styles.mapDot, styles.mapDotLegendActive]} />
            <Text style={styles.legendText}>Con representantes</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.mapDot, styles.mapDotNeutral]} />
            <Text style={styles.legendText}>Sin representantes</Text>
          </View>
        </View>
        <Text style={styles.mapSource}>Fuente: IGN / Georef Argentina</Text>
      </Pressable>
    </View>
  );
}
