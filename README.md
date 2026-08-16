# DJOUNE-TIENDA · Backend de integración con Dropi

Este servidor es el intermediario seguro entre `djoune-tienda.html` y la API
de Dropi. Guarda tu `dropi-integration-key` como variable de entorno —
nunca aparece en el HTML ni en el navegador del cliente.

## 1. Probarlo en tu computador (opcional, antes de desplegar)

```bash
npm install
cp .env.example .env
# edita .env con tus datos (puede quedar vacío por ahora, sirve igual)
npm start
```

Abre `http://localhost:3000/health` — debe responder `{"ok":true, ...}`.

## 2. Desplegarlo gratis en Render.com (recomendado, sin tarjeta)

1. Crea un repositorio en GitHub y sube esta carpeta (`dropi-backend`).
   **Asegúrate de que `.env` NO se suba** (el `.gitignore` ya lo evita).
2. Ve a https://render.com → crea cuenta gratis → **New +** → **Web Service**.
3. Conecta tu repositorio de GitHub.
4. Configuración:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Plan:** Free
5. En la pestaña **Environment**, agrega las variables (las mismas del
   `.env.example`, pero SIN el archivo — se cargan una por una en el panel):
   `DROPI_BASE_URL_TEST`, `DROPI_BASE_URL_PROD`, `DROPI_ENV`,
   `DROPI_INTEGRATION_KEY`, `WAREHOUSE_*`, `ALLOWED_ORIGINS`,
   `STORE_SHARED_SECRET` (inventa un texto largo y aleatorio).
6. Deploy. Render te da una URL pública tipo:
   `https://djoune-dropi.onrender.com`

Nota: el plan gratis de Render "duerme" el servicio si no recibe tráfico
por un rato (la primera petición después de dormir tarda unos segundos
en responder). Para un plan de producción real, considera el plan pago
con IP estática si Dropi exige IP fija además del dominio.

## 3. Pedir la clave nueva a Dropi

Escríbele al equipo de integraciones/TI de Dropi (o desde tu panel, sección
Integraciones) y pídeles:

- Generar una **nueva** `dropi-integration-key` para tu integración propia
  (aclara que NO es para DropXFlow).
- El **dominio** a autorizar: el que te dio Render en el paso 2
  (ej. `djoune-dropi.onrender.com`).
- Acceso al **ambiente de pruebas (test)**, además del de producción.
- Las **URLs base** exactas de test y producción para tu cuenta/país
  (Chile, `app.dropi.cl`).
- Tus datos: nombre completo, documento de identidad, correo.
- Cuéntales el uso proyectado (cuántas órdenes/día esperas al inicio).

## 4. Configurar lo que te devuelvan

Cuando tengas la clave y las URLs:

1. En Render → tu servicio → **Environment** → pega:
   - `DROPI_BASE_URL_TEST` y `DROPI_BASE_URL_PROD`
   - `DROPI_INTEGRATION_KEY`
   - Los datos de tu bodega (`WAREHOUSE_*`)
2. Abre `server.js` y revisa los bloques marcados `// TODO:` — ahí están
   las rutas (`/integrations/...`) y nombres de campos que armé con
   fragmentos públicos de la documentación de Dropi. Ajústalos con la
   documentación completa que te den (nombres exactos de endpoints y
   campos pueden variar).
3. Verifica `id` de producto de Dropi (`dropiProductId`) para cada
   producto de tu catálogo — sin eso, no se puede crear la orden.

## 5. Conectar la tienda

En `djoune-tienda.html` hay una constante `DROPI_BACKEND_URL` cerca del
inicio del `<script>`. Ponle la URL de Render (sin barra al final) y el
mismo `STORE_SHARED_SECRET` que configuraste aquí. Con eso, cada pedido
pagado en la tienda también intentará crear la orden real en Dropi.
