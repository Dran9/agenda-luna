# Proyecto: Luna Mandala — Plataforma de Agendamiento Multi-Terapeuta

## Qué es
Plataforma de agendamiento de sesiones terapéuticas con múltiples terapeutas, admin premium, WhatsApp integrado, contabilidad y analytics. Basado en agenda4.0 y adaptado para Luna Mandala.

## Stack
- **Server:** Express + MySQL — `server/`
- **Client:** React 18 + Vite + Tailwind — `client/`
- **Integraciones:** Google Calendar (múltiples calendarios compartidos), WhatsApp Cloud API (Meta), Google Vision OCR
- **Deploy:** Hostinger (Business Web Hosting, Node.js, git push deploy)

## Reglas críticas (NO ignorar)

### Hostinger
- `dns.setDefaultResultOrder('ipv4first')` DEBE ser la primera línea de `server/db.js`
- `client/dist/` se commitea al repo con hashes en filenames (Vite default)
- **NUNCA poner `maxAge` ni `immutable` en `express.static()` para assets** — LiteSpeed cachea a nivel proxy
- `express.static()` para assets usa `maxAge: 0, etag: false`
- **El script `build` en package.json raíz es un no-op** — Hostinger ejecuta `npm run build` en cada deploy
- Después de cambios en client/, correr `cd client && npm run build` y commitear `client/dist/`
- `express.static()` con `fs.existsSync()` guard obligatorio
- **SPA fallback usa `fs.readFileSync()`** (no `res.sendFile()`) para evitar cache de Express

### WhatsApp webhooks (cuando se active)
- Después de configurar Callback URL en Meta, SIEMPRE ejecutar:
  ```bash
  curl -X POST "https://graph.facebook.com/v18.0/{WABA_ID}/subscribed_apps" \
    -H "Authorization: Bearer {WA_TOKEN}"
  ```
  Sin esto, los mensajes reales NO llegan (solo los tests de Meta).

### Textos en español
- NUNCA usar unicode escapes (\u00f3, \u00e9, etc.) en archivos JSX
- Siempre escribir los caracteres directamente: ó, é, í, á, ú, ñ, ¿, ¡

### Buttons y state en React
- SIEMPRE poner `type="button"` en todo `<button>` que NO sea submit de form
- BookingFlow usa `useReducer` (NO múltiples useState mezclados)
- Cuando el state se "resetea" sospechar page reload primero, no bug de React

### Timezone
- Server: mysql2 con `timezone: '-04:00'` en db.js — NUNCA quitar
- Client: `Intl.DateTimeFormat` con `America/La_Paz`
- `toISOString()` devuelve UTC — para mostrar horas Bolivia usar `toLocaleTimeString('es-BO', { timeZone: 'America/La_Paz' })`
- NUNCA hacer doble conversión de timezone

### Arquitectura multi-terapeuta
- Tabla `therapists`: cada terapeuta tiene `gcal_calendar_id`, disponibilidad, fees, foto
- Un solo Google OAuth (cuenta propietaria) con calendarios compartidos
- Advisory lock key incluye `therapistId`: `booking:${tenantId}:${therapistId}:${dayStr}`
- Cron de recordatorios itera sobre todos los terapeutas activos
- `slots.js` y `booking.js` usan config del terapeuta cuando `therapist_id` se provee

### Preferencias de diseño
- NO usar emojis en la UI (excepto banderas en selector de país)
- Fonts: +2pt respecto al diseño base
- Mobile: padding 12px en móvil, 24px en >=520px
- Branding: morado `#7c3d6e`

## Flujo de booking (Luna Mandala)
```
Screen 0: Selección de terapeuta
Screen 1: Calendario + Slots (filtrado por terapeuta)
Screen 2: Input teléfono
Screen 3: Confirmación → POST /api/book { phone, date_time, therapist_id }
   ├── "booked" → Screen 5 (éxito)
   ├── "needs_onboarding" → campos aparecen → resubmit
   └── "has_appointment" → Screen 6 (cita existente vs nueva elegida)
Screen 5: Éxito
Screen 6: Ya tiene cita → "Reagendar" o "Conservar"
```

## Archivos clave
- `client/src/pages/BookingFlow.jsx` — flujo de booking (screens 0-7)
- `client/src/components/Calendar.jsx` — calendario con daysWithSlots
- `server/routes/therapists.js` — CRUD terapeutas (público + admin)
- `server/routes/booking.js` — createBooking, endpoints /book y /reschedule
- `server/routes/slots.js` — genera slots libres leyendo GCal
- `server/services/booking.js` — lógica de negocio de booking
- `server/db.js` — schema MySQL, tabla therapists, seed

## Variables de entorno
Ver `.env.example`. Se configuran en hPanel de Hostinger.
La DB debe ser nueva (NO compartir con agenda4.0).

## Estado (2026-04-03)

### Implementado
- Tabla `therapists` en schema DB
- `therapist_id` FK en `appointments` y `clients`
- `GET /api/therapists/public` — lista para booking flow
- `GET /api/therapists/:id/config` — config pública por terapeuta
- `GET /api/therapists/:id/photo` — foto del terapeuta
- CRUD admin en `/api/admin/therapists`
- `server/services/slots.js` usa config por terapeuta
- `server/services/booking.js` usa calendar y fees por terapeuta
- Cron itera sobre todos los terapeutas activos
- Screen 0 en BookingFlow (selección de terapeuta)
- Admin page Terapeutas (`/admin/therapists`)
- Nav item "Terapeutas" en AdminLayout (ícono UserCog, morado)
- Seed: tenant "lunamandala" / "Luna Mandala"

### Pendiente
- Crear DB MySQL nueva en Hostinger para Luna Mandala
- Configurar Google OAuth con cuenta propietaria de calendarios
- Agregar terapeutas reales con sus gcal_calendar_id
- Deploy en Hostinger (nuevo site)
- WhatsApp: pendiente hasta definir cuenta Meta de Luna Mandala

### Lecciones de deploy
- `client/dist/` debe incluirse en commits
- Package.json raíz `build` debe ser no-op
- LiteSpeed en Hostinger no respeta `Cache-Control` de Express para assets
