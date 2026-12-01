# DentalTrack

Aplicación móvil y web B2C centrada en el paciente para centralizar, organizar y dar trazabilidad al seguimiento odontológico personal entre consultas y clínicas, de forma independiente a los ERP clínicos.

---

## 1. Descripción del proyecto

- **¿Qué problema resuelve?** La fragmentación y pérdida de continuidad del historial dental en manos del paciente: cada clínica guarda su propia ficha en un ERP cerrado y el paciente queda con documentos sueltos (presupuestos y recetas técnicas difíciles de interpretar y vincular por pieza), perdiendo el rastro de citas, avances por sesión, pagos pendientes y cuidados entre consultas.
- **¿Qué hace?** Entrega un registro dental propio y portable que reúne:
  - **Odontograma anatómico interactivo** de 32 piezas permanentes con identidad canónica neutral, cambio instantáneo entre nomenclatura **FDI** y **Universal**, detalle clínico por pieza y filtro de atenciones por **Mes y año**.
  - **Digitalización local con OCR y confirmación humana obligatoria** para presupuestos (tablas y listas) y recetas odontológicas: el OCR solo propone un borrador editable y nunca persiste datos clínicos sin validación del usuario.
  - **Seguimiento longitudinal unificado** con Agenda mensual, Tratamientos multi-sesión, Historial filtrable, control separado de prestaciones y abonos, y recordatorios locales en el dispositivo.
  - **Ayuda contextual verificada («¿Qué significa?»)** respaldada por catálogo curado y **MedlinePlus NIH en español**, enviando únicamente el término público (sin datos personales ni diagnósticos).
  - **Soporte multi-perfil** para gestionar el historial personal y el de integrantes de la familia dentro de la misma cuenta.
- **¿A quién va dirigido?** Pacientes en tratamientos odontológicos de varias sesiones (endodoncia, ortodoncia, rehabilitación) y familias que administran la salud dental de más de un integrante.

---

## 2. Tecnologías utilizadas

| Capa | Tecnologías |
| :--- | :--- |
| **Aplicación móvil y web** | Expo SDK 57, React Native 0.86, Expo Router, TypeScript estricto, React 19, Tailwind CSS v4 + Uniwind, sistema de diseño **«Porcelana»** (`src/ui/kit/*`), odontograma vectorial SVG y Reanimated. |
| **Backend y Base de Datos** | Supabase (**Supabase Auth** con sesiones JWT y **PostgreSQL** con políticas Row Level Security por cuenta y funciones RPC atómicas). |
| **Almacenamiento y avisos locales** | Originales fotográficos/documentales resguardados localmente en el dispositivo (`expo-file-system` en móvil / `IndexedDB` en web), SQLite (`expo-sqlite`) y recordatorios con `expo-notifications`. |
| **Servicio OCR local (`:8124`)** | Node.js + **RapidOCR (ONNXRuntime)** con respaldo automático **Tesseract.js en español** (`@tesseract.js-data/spa`), procesando imágenes localmente sin enviarlas a terceros. |
| **Ayuda contextual (`:8130`)** | Catálogo odontológico local curado + **MedlinePlus Web Service API en español (NIH/NLM)** gratuita, verificable y sin API key. |
| **Validación y pruebas** | Playwright (pruebas E2E sobre flujos reales y casos de uso), Vitest (pruebas unitarias), ESLint y TypeScript (`tsc --noEmit`). |

---

## 3. Arquitectura de la solución

DentalTrack integra en un solo flujo la aplicación cliente, la persistencia privada por cuenta en Supabase y dos servicios locales desacoplados para OCR y ayuda contextual:

```text
[ Paciente ] ──► [ App DentalTrack · Expo / React Native / TypeScript ]
                    ├── 1. Sesión y datos clínicos ──► [ Supabase: Auth + PostgreSQL (RLS) ]
                    ├── 2. Originales locales      ──► [ Dispositivo (FileSystem / IndexedDB) ]
                    ├── 3. Foto → borrador OCR     ──► [ Servicio OCR local (:8124 · RapidOCR ONNX) ]
                    │      └─ solo guarda en PostgreSQL tras confirmación humana
                    ├── 4. Término público → fuente ─► [ Servicio Educación (:8130 · MedlinePlus NIH ES) ]
                    └── 5. Recordatorios           ──► [ Avisos locales (expo-notifications) ]
```

---

## 4. Instrucciones para ejecutar el proyecto

### Requisitos previos

- Node.js 22+ y npm.
- *(Opcional para OCR con RapidOCR)* Python 3.10+ con `rapidocr-onnxruntime` (si no está disponible, el servicio OCR usa automáticamente el respaldo local `Tesseract.js` en español).

### Ejecución local en Windows

1. Instalar dependencias:
   ```powershell
   npm ci
   ```
2. *(Opcional)* Copiar `.env.example` a `.env` y completar `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Sin `.env`, la aplicación inicia en **modo Demo local**.
3. Iniciar los servicios:
   - **Aplicación web/móvil en desarrollo:** `npm start` (o doble clic en `INICIAR_DENTALTRACK.bat` para levantar el paquete compilado en `http://127.0.0.1:8115`).
   - **Servicio OCR local:** `npm run ocr` (`http://127.0.0.1:8124/health`).
   - **Servicio de ayuda contextual:** `npm run education` (`http://127.0.0.1:8130/health`).

### Verificación técnica

```powershell
npm run typecheck
npm run lint
npm test
npx expo export --platform web
```

### Variables de entorno y seguridad

- `.env` (no versionado) acepta `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. **Nunca** colocar `service_role` ni claves secretas en variables `EXPO_PUBLIC_*`.
- Con Supabase configurado se exige inicio de sesión real y los errores de red nunca provocan fallback silencioso a demo.
- Para inicializar una instancia nueva de Supabase, aplicar en orden las migraciones de `supabase/migrations/`.

---

## 5. Integrantes del equipo y roles

- **Asignatura:** Capstone (`PTY 4614 - 006D`) · **Sede Maipú** · **Docente:** Aldo Alberto Martínez

| Integrante | Rol principal | Responsabilidades |
| :--- | :--- | :--- |
| **Leo Gutiérrez** | Desarrollo móvil, backend e integración | Arquitectura e interfaz en Expo/React Native, base de datos PostgreSQL y autenticación en Supabase (RLS), integración de OCR local y MedlinePlus NIH, pruebas E2E y documentación técnica. |
| **Ignacio Contreras** | Diseño UX/UI y validación | Diseño UX/UI inicial, arquitectura de navegación, flujos centrados en el paciente, prototipo interactivo en Figma, casos de prueba y apoyo en validación funcional. |

---

## 6. Metodología de trabajo

El equipo trabajó con un **desarrollo incremental por fases e hitos** adaptado a un equipo de dos personas, siguiendo un ciclo semanal de **planificar hito → construir → probar → ajustar alcance**:

1. **Fase 1 · Definición y UX/UI:** levantamiento de la problemática centrada en el paciente, definición de flujos de usuario y prototipo interactivo en Figma.
2. **Fase 2 · Núcleo técnico:** base de datos privada en Supabase con políticas RLS, odontograma interactivo de 32 piezas, digitalización OCR inicial y seguimiento longitudinal.
3. **Fase 3 · Consolidación y cierre:** sistema visual **«Porcelana»**, soporte estructurado de presupuestos y recetas en RapidOCR, migración a **MedlinePlus NIH en español**, mejoras de filtrado por mes y año, y validación E2E completa con Playwright.

---

## 7. Estructura del repositorio

| Ruta | Contenido |
| :--- | :--- |
| `app/` | Rutas de Expo Router (`(auth)`, `(onboarding)`, `(app)/(tabs)`, detalles y captura) |
| `src/ui/` | Tokens y componentes del sistema de diseño **«Porcelana»** (`tokens.ts`, `kit/*`) |
| `src/domain/` | Identidad dental canónica neutral y reglas de negocio |
| `src/features/` | Odontograma, detalle por pieza, seguimiento, documentos/OCR, recordatorios, educación y perfil |
| `src/infra/` | Repositorios Supabase y almacenamiento local de originales |
| `supabase/migrations/` | Esquema SQL reproducible, políticas RLS y funciones RPC atómicas |
| `services/` | Servidores locales `web` (`:8115`), `ocr` (`:8124`) y `education` (`:8130`) |
| `scripts/` | Utilidades de arranque local, integridad de fuentes y pruebas de base de datos |
