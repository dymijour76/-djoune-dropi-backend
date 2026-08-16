/**
 * DJOUNE-TIENDA <-> Dropi backend proxy
 * ---------------------------------------------------------------
 * Este servidor es el ÚNICO lugar donde vive tu dropi-integration-key.
 * La tienda (djoune-tienda.html), que corre en el navegador del cliente,
 * nunca ve esa clave: solo le habla a este servidor, y este servidor
 * es el que le habla a Dropi.
 *
 * ANTES DE USARLO EN SERIO revisa cada bloque marcado con "// TODO:" --
 * son los puntos donde falta confirmar la ruta/campo exacto con la
 * documentación oficial que te entregue Dropi (las rutas de este
 * archivo están basadas en fragmentos públicos de su documentación,
 * pero pueden variar según tu país/plan).
 */

const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");
require("dotenv").config();

const app = express();
app.use(express.json());

// ---------------------------------------------------------------
// Seguridad básica: solo tu tienda puede llamar a este backend
// ---------------------------------------------------------------
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "*")
  .split(",")
  .map(s => s.trim());

app.use(cors({
  origin: allowedOrigins.includes("*") ? true : allowedOrigins,
}));

// Secreto compartido opcional entre la tienda y este backend (además del CORS).
// Genera un valor largo y aleatorio y ponlo también en djoune-tienda.html.
const STORE_SHARED_SECRET = process.env.STORE_SHARED_SECRET || "";

function requireStoreSecret(req, res, next) {
  if (!STORE_SHARED_SECRET) return next(); // si no configuraste secreto, no bloquea
  const got = req.header("x-store-secret");
  if (got !== STORE_SHARED_SECRET) {
    return res.status(401).json({ error: "No autorizado" });
  }
  next();
}

// ---------------------------------------------------------------
// Config de Dropi
// ---------------------------------------------------------------
const DROPI_ENV = process.env.DROPI_ENV === "prod" ? "prod" : "test";
const DROPI_BASE_URL = DROPI_ENV === "prod"
  ? process.env.DROPI_BASE_URL_PROD
  : process.env.DROPI_BASE_URL_TEST;

const DROPI_KEY = process.env.DROPI_INTEGRATION_KEY || "";

// TODO: confirma con Dropi las rutas exactas para tu cuenta/país.
// Estas son las que aparecen en fragmentos de su documentación pública;
// puede que en tu plataforma tengan un prefijo distinto (ej. /api/, /v1/, etc).
const DROPI_PATHS = {
  cities: "/integrations/list-cities",     // TODO: confirmar
  departments: "/integrations/list-departments", // TODO: confirmar
  createOrder: "/integrations/orders",     // TODO: confirmar
  productDetail: (id) => `/integrations/products/${id}`, // TODO: confirmar
};

function dropiHeaders() {
  if (!DROPI_KEY) {
    throw new Error(
      "Falta DROPI_INTEGRATION_KEY en las variables de entorno del servidor."
    );
  }
  return {
    "Content-Type": "application/json",
    "dropi-integration-key": DROPI_KEY,
  };
}

async function dropiFetch(path, options = {}) {
  if (!DROPI_BASE_URL || DROPI_BASE_URL.includes("CONFIRMAR-CON-DROPI")) {
    throw new Error(
      "Falta configurar DROPI_BASE_URL_TEST / DROPI_BASE_URL_PROD con la URL real que te dé Dropi."
    );
  }
  const res = await fetch(DROPI_BASE_URL + path, {
    ...options,
    headers: { ...dropiHeaders(), ...(options.headers || {}) },
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`Dropi respondió ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// ---------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    dropiEnv: DROPI_ENV,
    dropiConfigured: Boolean(DROPI_KEY) && Boolean(DROPI_BASE_URL) && !DROPI_BASE_URL.includes("CONFIRMAR-CON-DROPI"),
  });
});

// Lista de ciudades de Dropi (para que la tienda pida cod_dane real,
// en vez de que el cliente escriba la ciudad a mano).
app.get("/api/dropi/cities", requireStoreSecret, async (req, res) => {
  try {
    const data = await dropiFetch(DROPI_PATHS.cities, { method: "GET" });
    res.json(data);
  } catch (e) {
    console.error("Error listando ciudades de Dropi:", e.data || e.message);
    res.status(e.status || 500).json({ error: e.message, detail: e.data || null });
  }
});

// Crear una orden real en Dropi a partir de un pedido de la tienda.
// Body esperado (lo arma djoune-tienda.html):
// {
//   client: { name, phone, address, cityCodDane },
//   codOnDelivery: boolean,          // contraentrega o pago anticipado
//   amount: number,                  // total de la orden
//   items: [{ dropiProductId, price, qty }, ...]
// }
app.post("/api/dropi/orders", requireStoreSecret, async (req, res) => {
  const { client, codOnDelivery, amount, items } = req.body || {};

  if (!client || !client.name || !client.phone || !client.address || !client.cityCodDane) {
    return res.status(400).json({ error: "Faltan datos del cliente o de la ciudad (cod_dane)." });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "El pedido no tiene productos." });
  }
  if (items.some(it => !it.dropiProductId)) {
    return res.status(400).json({
      error: "Uno o más productos no tienen dropiProductId asignado. " +
             "Ese producto no existe en el catálogo de Dropi todavía, mapea el ID antes de vender.",
    });
  }

  // TODO: ajustar nombres de campos exactos según la documentación que te
  // confirme Dropi -- esta forma está basada en fragmentos públicos vistos
  // (EnvioConCobro, amount, ciudad_destino.cod_dane, products[].id/price,
  // external_warehouse_* para tu bodega remitente).
  const payload = {
    EnvioConCobro: Boolean(codOnDelivery),
    amount: amount,
    ciudad_destino: { cod_dane: client.cityCodDane },
    nombre_destinatario: client.name,
    telefono_destinatario: client.phone,
    direccion_destinatario: client.address,
    products: items.map(it => ({ id: it.dropiProductId, price: it.price })),

    // Remitente (tu bodega) -- viene de tus variables de entorno.
    external_warehouse_contact_name: process.env.WAREHOUSE_CONTACT_NAME || "",
    external_warehouse_contact_surname: process.env.WAREHOUSE_CONTACT_SURNAME || "",
    external_warehouse_phone: process.env.WAREHOUSE_PHONE || "",
    external_warehouse_address: process.env.WAREHOUSE_ADDRESS || "",
    external_warehouse_city: process.env.WAREHOUSE_CITY_ID || "",
  };

  try {
    const data = await dropiFetch(DROPI_PATHS.createOrder, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    res.json({ ok: true, dropi: data });
  } catch (e) {
    console.error("Error creando orden en Dropi:", e.data || e.message);
    res.status(e.status || 500).json({ error: e.message, detail: e.data || null });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor DJOUNE-Dropi escuchando en puerto ${PORT} (ambiente Dropi: ${DROPI_ENV})`);
});
