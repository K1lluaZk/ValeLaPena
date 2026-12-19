# ¿Vale la Pena Hoy?

Aplicación en español para comparar smartphones y decidir si conviene comprarlos hoy. Usa MobileAPI.dev para cargar teléfonos de Apple, Samsung, Google y Xiaomi en el catálogo y enriquecer las especificaciones e imágenes. El catálogo editorial local conserva precios orientativos, soporte y veredictos; los modelos nuevos de la API aparecen como pendientes de evaluación hasta completar esos datos.

## Requisitos

Node.js 20 o superior y npm.

## Conectar MobileAPI.dev

1. Crea una clave desde [MobileAPI.dev](https://mobileapi.dev/) y cópiala en `.env` (también se admite `.env.local`):

   ```env
   MOBILEAPI_API_KEY=tu_clave
   ```

2. Arranca la app con `npm run dev`.

La clave solo se lee en el servidor; no se envía al navegador. El catálogo solicita 20 teléfonos por página y busca en MobileAPI por nombre, fabricante o año. La búsqueda espera 500 ms después de escribir. Los resultados de búsqueda pueden incluir menos de 20 teléfonos cuando MobileAPI devuelve otros tipos de dispositivos.

La ruta `/api/mobileapi/catalog?page=1&limit=20&q=Samsung` acepta `page`, `limit` (hasta 50) y `q` opcional. Un año como `2024` busca por año, y `Samsung 2024` filtra los resultados de Samsung por año. Los filtros de veredicto y categoría se aplican al catálogo editorial local, que contiene las evaluaciones disponibles.

Cada página nueva puede consumir un crédito de MobileAPI. El servidor reutiliza resultados durante 24 horas cuando conserva la instancia y Vercel puede almacenarlos en su CDN. La caché de Vercel es regional y puede desalojar respuestas antes de ese plazo. Las consultas puntuales de fichas editoriales también consumen créditos cuando no están en caché. Revisa la cuota de tu plan en MobileAPI.

### Despliegue en Vercel

Las rutas de MobileAPI están implementadas como Vercel Functions en `api/mobileapi/`; el servidor Node local (`server/index.mjs`) no se ejecuta en producción en Vercel. En **Project Settings → Environment Variables**, configura `MOBILEAPI_API_KEY` para Production (y Preview, si corresponde), sin prefijo `VITE_`. Después de guardar o cambiar la clave, vuelve a desplegar para que las funciones reciban el valor.

Sin una clave, o si la API no está disponible, la aplicación sigue con el catálogo local. El archivo `.env.example` muestra el formato de configuración.

## Comandos

- `npm run dev`: inicia Vite y el proxy local de MobileAPI.
- `npm run build`: genera la app de producción.
- `npm start`: sirve `dist` y el proxy de API; primero ejecuta `npm run build`.
- `npm run preview`: igual que `npm start`.

Los precios, veredictos y años de soporte son estimaciones editoriales orientativas. MobileAPI aporta campos técnicos e imágenes, no el precio de tienda dominicano ni el veredicto de compra.
