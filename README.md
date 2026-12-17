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

La clave solo se lee en el servidor Node; no se envía al bundle del navegador. Al cargar el catálogo, el servidor consulta una página de hasta 50 dispositivos por marca para Apple, Samsung, Google y Xiaomi. La respuesta se guarda durante 30 días, por lo que la primera carga puede consumir hasta cuatro solicitudes y las siguientes usan la caché. Las fichas del catálogo editorial pueden hacer una búsqueda puntual adicional, también guardada durante 30 días. El plan gratuito documenta 50 solicitudes por mes y 5 por minuto.

### Despliegue en Vercel

Las rutas de MobileAPI están implementadas como Vercel Functions en `api/mobileapi/`; el servidor Node local (`server/index.mjs`) no se ejecuta en producción en Vercel. En **Project Settings → Environment Variables**, configura `MOBILEAPI_API_KEY` para Production (y Preview, si corresponde), sin prefijo `VITE_`. Después de guardar o cambiar la clave, vuelve a desplegar para que las funciones reciban el valor.

Sin una clave, o si la API no está disponible, la aplicación sigue con el catálogo local. El archivo `.env.example` muestra el formato de configuración.

## Comandos

- `npm run dev`: inicia Vite y el proxy local de MobileAPI.
- `npm run build`: genera la app de producción.
- `npm start`: sirve `dist` y el proxy de API; primero ejecuta `npm run build`.
- `npm run preview`: igual que `npm start`.

Los precios, veredictos y años de soporte son estimaciones editoriales orientativas. MobileAPI aporta campos técnicos e imágenes, no el precio de tienda dominicano ni el veredicto de compra.
