// Base de Datos Semilla para GorraFlow (Simulación de Chats de WhatsApp e Insumos)

const initialChats = [
  {
    id: "chat-001",
    clientName: "Distribuidora Sport Lima",
    avatar: "SL",
    phone: "+51 987 654 321",
    status: "online",
    unreadCount: 3,
    messages: [
      {
        id: "msg-101",
        sender: "client",
        type: "text",
        text: "Hola! Necesito montar el pedido para esta semana. Te mando las fotos de referencia y cantidades.",
        time: "14:15"
      },
      {
        id: "msg-102",
        sender: "client",
        type: "media",
        mediaUrl: "images/gorra_plana_azul.png",
        caption: "De esta de visera plana azul rey con copa de lona oscura queremos 50 unidades. Con bordado frontal en 3D blanco.",
        time: "14:16",
        analysed: false,
        // AI Suggested specs for this image:
        suggestedSpecs: {
          quantity: 50,
          model: "Plano",
          fabricType: "Dril Algodón",
          colors: {
            copa: "#1e3a8a",       // Royal Blue Darkish
            viseraSup: "#0f172a",   // Slate Navy
            viseraInf: "#1e40af",   // Royal Blue
            boton: "#0f172a",       // Slate Navy
            ojales: "#ffffff"       // White
          },
          embroidery: {
            frontal: true,
            izquierdo: false,
            derecho: false,
            posterior: false
          }
        }
      },
      {
        id: "msg-103",
        sender: "client",
        type: "media",
        mediaUrl: "images/gorra_curva_roja.png",
        caption: "Y de este modelo curvo deportivo en rojo carmesí con visera negra queremos 45 unidades. Lleva correa con hebilla de metal atrás y bordados laterales.",
        time: "14:18",
        analysed: false,
        suggestedSpecs: {
          quantity: 45,
          model: "Curvo",
          fabricType: "Poliéster Gabardina",
          colors: {
            copa: "#dc2626",       // Crimson Red
            viseraSup: "#000000",   // Black
            viseraInf: "#000000",   // Black
            boton: "#dc2626",       // Crimson Red
            ojales: "#000000"       // Black
          },
          embroidery: {
            frontal: false,
            izquierdo: true,
            derecho: true,
            posterior: false
          }
        }
      },
      {
        id: "msg-104",
        sender: "client",
        type: "text",
        text: "Me avisas a cuánto sale y cuándo ingresaría a corte.",
        time: "14:19"
      }
    ]
  },
  {
    id: "chat-002",
    clientName: "Confecciones del Norte Chiclayo",
    avatar: "CN",
    phone: "+51 955 888 123",
    status: "offline",
    unreadCount: 1,
    messages: [
      {
        id: "msg-201",
        sender: "client",
        type: "text",
        text: "Estimados, les adjunto la gorra verde plana reflectiva para colegios que pidieron de muestra. Necesitamos fabricar 60 unidades.",
        time: "11:32"
      },
      {
        id: "msg-202",
        sender: "client",
        type: "media",
        mediaUrl: "images/gorra_plana_verde.png",
        caption: "Visera plana rígida con regulador verde. Botón superior negro con ojales negros. Lleva bordado en el frente y posterior.",
        time: "11:35",
        analysed: false,
        suggestedSpecs: {
          quantity: 60,
          model: "Plano",
          fabricType: "Microfibra impermeab.",
          colors: {
            copa: "#16a34a",       // Green
            viseraSup: "#16a34a",   // Green
            viseraInf: "#15803d",   // Green Dark
            boton: "#000000",       // Black
            ojales: "#005500"       // Dark Green
          },
          embroidery: {
            frontal: true,
            izquierdo: false,
            derecho: false,
            posterior: true
          }
        }
      }
    ]
  },
  {
    id: "chat-003",
    clientName: "Tienda Urban Sport Arequipa",
    avatar: "US",
    phone: "+51 940 777 444",
    status: "online",
    unreadCount: 0,
    messages: [
      {
        id: "msg-301",
        sender: "client",
        type: "text",
        text: "Hola, ¿tienen stock de dril negro? Queremos hacer una campaña promocional con 80 gorras curvas básicas bordadas a la izquierda únicamente.",
        time: "Ayer"
      },
      {
        id: "msg-302",
        sender: "client",
        type: "media",
        mediaUrl: "images/gorra_curva_negra.png",
        caption: "Totalmente negra en lona pesada con hebilla ajustable plateada. Bordado lateral izquierdo en dorado.",
        time: "Ayer",
        analysed: false,
        suggestedSpecs: {
          quantity: 80,
          model: "Curvo",
          fabricType: "Dril Algodón",
          colors: {
            copa: "#000000",       // Black
            viseraSup: "#000000",   // Black
            viseraInf: "#060606",   // Black Tint
            boton: "#000000",       // Black
            ojales: "#ffffff"       // White
          },
          embroidery: {
            frontal: false,
            izquierdo: true,
            derecho: false,
            posterior: false
          }
        }
      }
    ]
  }
];

// Preloaded analyzed orders to allow starting production batch trials immediately.
// Combined sum of these: 50 + 40 + 60 + 55 + 50 = 255. Adding a few more to help hit 300 easily.
const initialOrders = [
  {
    id: "PED-101",
    client: "Distribuidora Sport Lima",
    model: "Plano",
    fabricType: "Dril Algodón",
    colors: {
      copa: "#0f172a",
      viseraSup: "#0f172a",
      viseraInf: "#1e293b",
      boton: "#ef4444",
      ojales: "#ef4444"
    },
    embroidery: { frontal: true, izquierdo: false, derecho: false, posterior: false },
    quantity: 50,
    status: "pendiente", // pendiente, agrupado
    loteId: null
  },
  {
    id: "PED-102",
    client: "Pedro López (Tienda Sport)",
    model: "Curvo",
    fabricType: "Dril Algodón",
    colors: {
      copa: "#000000",
      viseraSup: "#000000",
      viseraInf: "#1f2937",
      boton: "#000000",
      ojales: "#d946ef"
    },
    embroidery: { frontal: true, izquierdo: true, derecho: false, posterior: false },
    quantity: 40,
    status: "pendiente",
    loteId: null
  },
  {
    id: "PED-103",
    client: "Carlos Ortiz",
    model: "Plano",
    fabricType: "Dril Algodón",
    colors: {
      copa: "#1e3a8a",
      viseraSup: "#1e293b",
      viseraInf: "#1e293b",
      boton: "#1e3a8a",
      ojales: "#ffffff"
    },
    embroidery: { frontal: true, izquierdo: false, derecho: true, posterior: false },
    quantity: 60,
    status: "pendiente",
    loteId: null
  },
  {
    id: "PED-104",
    client: "Gorras Promocionales Sur",
    model: "Curvo",
    fabricType: "Poliéster Gabardina",
    colors: {
      copa: "#dc2626",
      viseraSup: "#dc2626",
      viseraInf: "#991b1b",
      boton: "#000000",
      ojales: "#000000"
    },
    embroidery: { frontal: true, izquierdo: false, derecho: false, posterior: true },
    quantity: 110,
    status: "pendiente",
    loteId: null
  },
  {
    id: "PED-105",
    client: "Pedro López (Tienda Sport)",
    model: "Plano",
    fabricType: "Acrílico Lana",
    colors: {
      copa: "#4b5563",
      viseraSup: "#1f2937",
      viseraInf: "#1f2937",
      boton: "#4b5563",
      ojales: "#ffffff"
    },
    embroidery: { frontal: true, izquierdo: true, derecho: true, posterior: true },
    quantity: 75,
    status: "pendiente",
    loteId: null
  },
  {
    id: "PED-106",
    client: "Confecciones Norte",
    model: "Curvo",
    fabricType: "Dril Algodón",
    colors: {
      copa: "#16a34a",
      viseraSup: "#0f172a",
      viseraInf: "#0f172a",
      boton: "#16a34a",
      ojales: "#16a34a"
    },
    embroidery: { frontal: true, izquierdo: false, derecho: false, posterior: false },
    quantity: 50,
    status: "pendiente",
    loteId: null
  }
];

const initialBatches = [
  {
    id: "LOTE-101",
    model: "Plano",
    mainColor: "#1e3a8a", // Azul
    colorsText: "Copa Azul, Visera Slates, Botón Azul",
    quantity: 340,
    startDate: "16-07-2026",
    status: "bordado", // espera, corte, bordado, costura, terminado
    priority: "alta",
    ordersInside: ["PED-050", "PED-051"],
    hardware: "Reguladores de Plástico Broche (340 pzas)",
    fabricsNeeded: [
      { name: "Dril Algodón Azul (Copa)", value: "35 mts" },
      { name: "Gabardina Negra (Visera Sup)", value: "12 mts" },
      { name: "Ojales Bordados Hilo Blanco", value: "6 cono" }
    ],
    embroideryLocations: "Frontal 3D, Lateral Derecho Plano"
  },
  {
    id: "LOTE-102",
    model: "Curvo",
    mainColor: "#e11d48", // Rojo
    colorsText: "Copa Roja, Visera Negra",
    quantity: 305,
    startDate: "15-07-2026",
    status: "corte",
    priority: "media",
    ordersInside: ["PED-055"],
    hardware: "Correta Ajustable con Hebilla Metálica (305 pzas + 305 hebillas)",
    fabricsNeeded: [
      { name: "Poliéster Gabardina Roja", value: "30 mts" },
      { name: "Gabardina Negra (Visera Sup/Inf)", value: "22 mts" }
    ],
    embroideryLocations: "Lateral Izquierdo, Lateral Derecho"
  }
];
