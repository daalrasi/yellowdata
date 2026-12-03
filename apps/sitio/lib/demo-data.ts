import {
  HeartPulse,
  Landmark,
  Banknote,
  ShieldAlert,
  Leaf,
  Building2,
  Sprout,
  type LucideIcon,
} from "lucide-react";

export type InsightType = "opportunity" | "alert" | "recommendation";

export interface Insight {
  type: InsightType;
  title: string;
  description: string;
}

export interface Entity {
  name: string;
  fields: string[];
}

export interface SectorData {
  id: string;
  label: string;
  icon: LucideIcon;
  datasetLabel: string;
  volume: string;
  kpis: { label: string; value: string }[];
  insights: Insight[];
  potential: string;
  chartLabel: string;
  chartValues: number[];
  entities: Entity[];
  bigDataFinding: string;
}

export const SECTORS: SectorData[] = [
  {
    id: "salud",
    label: "Salud",
    icon: HeartPulse,
    datasetLabel: "Historial de atenciones",
    volume: "1.2M registros",
    kpis: [
      { label: "Citas mensuales", value: "3,400" },
      { label: "Inasistencias", value: "22%" },
      { label: "Tiempo de espera", value: "27 min" },
    ],
    potential: "-30% en inasistencias",
    insights: [
      {
        type: "alert",
        title: "Alta tasa de inasistencias",
        description:
          "1 de cada 5 citas se pierde sin cancelación previa. Recordatorios automáticos por WhatsApp podrían reducir esto significativamente.",
      },
      {
        type: "opportunity",
        title: "Cuellos de botella en agenda",
        description:
          "Ciertos horarios concentran el 40% del tiempo de espera. Redistribuir la agenda con un modelo predictivo mejora la experiencia del paciente.",
      },
      {
        type: "recommendation",
        title: "Triage asistido por IA",
        description:
          "Un agente puede pre-clasificar la urgencia de cada caso a partir del motivo de consulta, agilizando la atención prioritaria.",
      },
    ],
    chartLabel: "Consultas atendidas por mes",
    chartValues: [2100, 2400, 2300, 2800, 3100, 3400],
    entities: [
      { name: "Paciente", fields: ["id_paciente", "nombre", "fecha_nacimiento", "eps"] },
      { name: "Cita", fields: ["id_cita", "fecha", "medico", "estado"] },
      { name: "Diagnóstico", fields: ["id_diagnostico", "cie10", "severidad"] },
    ],
    bigDataFinding:
      "El 68% de las reconsultas ocurre dentro de los primeros 15 días — patrón detectado al cruzar historia clínica y agenda.",
  },
  {
    id: "banca",
    label: "Banca",
    icon: Landmark,
    datasetLabel: "Historial de transacciones",
    volume: "4.8M registros",
    kpis: [
      { label: "Transacciones mensuales", value: "4.8M" },
      { label: "Fraude detectado", value: "0.4%" },
      { label: "Tiempo de aprobación", value: "3.2 seg" },
    ],
    potential: "+9% en retención de clientes clave",
    insights: [
      {
        type: "opportunity",
        title: "Segmentación de clientes de alto valor",
        description:
          "El 12% de los clientes genera el 61% del volumen transaccional — un modelo de segmentación permite ofertas personalizadas.",
      },
      {
        type: "alert",
        title: "Picos de fraude en horario nocturno",
        description:
          "Las transacciones marcadas como sospechosas se concentran entre 11pm y 3am — una regla adicional de verificación podría reducir falsos negativos.",
      },
      {
        type: "recommendation",
        title: "Score de riesgo en tiempo real",
        description:
          "Un modelo que evalúa cada transacción en milisegundos reduce la exposición a fraude sin afectar la experiencia del cliente.",
      },
    ],
    chartLabel: "Volumen transaccional por mes ($M)",
    chartValues: [320, 340, 310, 380, 410, 455],
    entities: [
      { name: "Cliente", fields: ["id_cliente", "tipo_producto", "segmento"] },
      { name: "Cuenta", fields: ["id_cuenta", "saldo", "tipo"] },
      { name: "Transacción", fields: ["id_transaccion", "monto", "canal", "fecha"] },
    ],
    bigDataFinding:
      "El 40% de las transacciones ocurre en solo 3 franjas horarias — útil para dimensionar capacidad de procesamiento.",
  },
  {
    id: "seguros",
    label: "Seguros",
    icon: Banknote,
    datasetLabel: "Historial de siniestros",
    volume: "890K registros",
    kpis: [
      { label: "Pólizas activas", value: "128,400" },
      { label: "Siniestros mensuales", value: "2,150" },
      { label: "Tiempo de liquidación", value: "9.4 días" },
    ],
    potential: "-25% en tiempo de liquidación",
    insights: [
      {
        type: "alert",
        title: "Concentración de siniestros en una región",
        description:
          "El 35% de los siniestros de auto proviene de una sola zona — posible ajuste de prima o alianza con talleres locales.",
      },
      {
        type: "opportunity",
        title: "Renovaciones en riesgo",
        description:
          "El 18% de las pólizas próximas a vencer pertenece a clientes con baja interacción reciente — priorizar el contacto reduce la fuga.",
      },
      {
        type: "recommendation",
        title: "Detección temprana de fraude en siniestros",
        description:
          "Un modelo puede señalar reclamaciones con patrones atípicos para revisión prioritaria del equipo de peritos.",
      },
    ],
    chartLabel: "Siniestros reportados por mes",
    chartValues: [1800, 1950, 2100, 1900, 2200, 2150],
    entities: [
      { name: "Asegurado", fields: ["id_asegurado", "poliza", "producto"] },
      { name: "Póliza", fields: ["id_poliza", "vigencia", "prima"] },
      { name: "Siniestro", fields: ["id_siniestro", "tipo", "monto", "estado"] },
    ],
    bigDataFinding:
      "Cruzando siniestros con datos climáticos se identificaron 3 eventos que explican el 22% de las reclamaciones del trimestre.",
  },
  {
    id: "defensa",
    label: "Defensa y Seguridad",
    icon: ShieldAlert,
    datasetLabel: "Registros de incidentes",
    volume: "610K registros",
    kpis: [
      { label: "Incidentes mensuales", value: "1,240" },
      { label: "Tiempo de respuesta", value: "8.1 min" },
      { label: "Zonas monitoreadas", value: "46" },
    ],
    potential: "-18% en tiempo de respuesta",
    insights: [
      {
        type: "alert",
        title: "Concentración horaria de incidentes",
        description:
          "El 45% de los incidentes reportados ocurre entre las 6pm y 10pm — útil para redistribuir turnos de vigilancia.",
      },
      {
        type: "opportunity",
        title: "Zonas con mejora sostenida",
        description:
          "3 zonas muestran una reducción sostenida de incidentes tras la última intervención — patrón replicable a otras áreas.",
      },
      {
        type: "recommendation",
        title: "Priorización de patrullaje con IA",
        description:
          "Un modelo de asignación puede sugerir rutas de patrullaje según el riesgo histórico por zona y franja horaria.",
      },
    ],
    chartLabel: "Incidentes reportados por mes",
    chartValues: [1400, 1300, 1250, 1180, 1210, 1240],
    entities: [
      { name: "Incidente", fields: ["id_incidente", "tipo", "zona", "fecha"] },
      { name: "Unidad", fields: ["id_unidad", "estado", "ubicacion"] },
      { name: "Reporte", fields: ["id_reporte", "severidad", "seguimiento"] },
    ],
    bigDataFinding:
      "El cruce de incidentes con datos de movilidad reveló 2 corredores con riesgo 3 veces mayor al promedio.",
  },
  {
    id: "ambiente",
    label: "Medio Ambiente",
    icon: Leaf,
    datasetLabel: "Sensores ambientales",
    volume: "2.3M lecturas",
    kpis: [
      { label: "Estaciones de monitoreo", value: "34" },
      { label: "Alertas de calidad de aire", value: "58 / mes" },
      { label: "Cobertura de reforestación", value: "62%" },
    ],
    potential: "-6h de anticipación ante picos",
    insights: [
      {
        type: "alert",
        title: "Picos de contaminación recurrentes",
        description:
          "Las alertas de calidad de aire se concentran en 4 estaciones — posible fuente puntual que amerita inspección.",
      },
      {
        type: "opportunity",
        title: "Zonas con potencial de reforestación",
        description:
          "El cruce de datos satelitales y de suelo identifica 3 zonas de alto potencial para proyectos de reforestación.",
      },
      {
        type: "recommendation",
        title: "Alertas predictivas tempranas",
        description:
          "Un modelo puede anticipar picos de contaminación con hasta 6 horas de anticipación para activar medidas preventivas.",
      },
    ],
    chartLabel: "Índice promedio de calidad del aire por mes",
    chartValues: [62, 58, 65, 70, 66, 60],
    entities: [
      { name: "Estación", fields: ["id_estacion", "ubicacion", "tipo_sensor"] },
      { name: "Lectura", fields: ["id_lectura", "fecha", "valor"] },
      { name: "Alerta", fields: ["id_alerta", "nivel", "causa_probable"] },
    ],
    bigDataFinding:
      "Procesando 2.3M lecturas de sensores se detectó una correlación entre tráfico vehicular y picos de PM2.5 en 4 estaciones.",
  },
  {
    id: "gobierno",
    label: "Gobierno",
    icon: Building2,
    datasetLabel: "Trámites y solicitudes",
    volume: "1.6M registros",
    kpis: [
      { label: "Trámites mensuales", value: "48,200" },
      { label: "Tiempo de respuesta", value: "6.3 días" },
      { label: "Satisfacción ciudadana", value: "71%" },
    ],
    potential: "+55% de trámites digitalizables",
    insights: [
      {
        type: "alert",
        title: "Cuello de botella en un trámite específico",
        description:
          "Un solo tipo de trámite concentra el 30% del tiempo total de respuesta — foco claro para optimización de proceso.",
      },
      {
        type: "opportunity",
        title: "Digitalización de trámites de alta demanda",
        description:
          "5 trámites presenciales concentran el 55% de las solicitudes — buenos candidatos para digitalizar primero.",
      },
      {
        type: "recommendation",
        title: "Chatbot de orientación ciudadana",
        description:
          "Un agente conversacional puede resolver las consultas más frecuentes y reducir la carga en ventanilla.",
      },
    ],
    chartLabel: "Trámites resueltos por mes",
    chartValues: [41000, 43500, 44800, 46200, 47100, 48200],
    entities: [
      { name: "Ciudadano", fields: ["id_ciudadano", "tipo_documento", "ubicacion"] },
      { name: "Trámite", fields: ["id_tramite", "tipo", "estado"] },
      { name: "Solicitud", fields: ["id_solicitud", "fecha", "canal"] },
    ],
    bigDataFinding:
      "El 65% de los trámites se inicia en los últimos 5 días del mes, generando cuellos de botella predecibles.",
  },
  {
    id: "agro",
    label: "Agro",
    icon: Sprout,
    datasetLabel: "Ofertas y ventas de productores (datos ilustrativos)",
    volume: "180K registros (ilustrativo)",
    kpis: [
      { label: "Ofertas mensuales", value: "1,850" },
      { label: "Productores activos", value: "320" },
      { label: "Tiempo de moderación", value: "2.1 días" },
    ],
    potential: "-25% en costo logístico por kilo (ilustrativo)",
    insights: [
      {
        type: "opportunity",
        title: "Rutas con capacidad ociosa",
        description:
          "Varias rutas operan por debajo del 60% de su capacidad — consolidar pedidos de una misma región baja el costo por kilo. Cifras ilustrativas.",
      },
      {
        type: "alert",
        title: "Fichas pendientes de moderación",
        description:
          "Las fichas nuevas esperan en promedio dos días para publicarse — un flujo de revisión asistido acelera la oferta disponible. Cifras ilustrativas.",
      },
      {
        type: "recommendation",
        title: "Marca blanca por operador",
        description:
          "Cada operador publica su plataforma con su propia marca, comisión y rutas sobre un mismo motor. Pruébalo en la demo navegable.",
      },
    ],
    chartLabel: "Ventas por mes, en millones de COP (ilustrativo)",
    chartValues: [42, 48, 51, 57, 63, 70],
    entities: [
      { name: "Productor", fields: ["id_productor", "tipo", "departamento"] },
      { name: "Producto", fields: ["id_producto", "linea", "precio_kg"] },
      { name: "Oferta", fields: ["id_oferta", "cantidad_kg", "estado"] },
    ],
    bigDataFinding:
      "Al cruzar ofertas, rutas y disponibilidad se identifican los corredores donde agrupar carga reduce el costo por kilo (dato ilustrativo).",
  },
];

export const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun"];
