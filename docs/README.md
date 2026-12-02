# Movikids · Landing Page (HCI for UX Design 2026-20)

Aplicación web interactiva y responsive basada en los mockups Web/Desktop y Mobile del Figma *Movikids – 4.6 Mockups*.
Solo HTML, CSS y JavaScript (sin dependencias; fuentes Google Fonts: Momo Trust Display y Oxygen Mono).

## Estructura
- `index.html` (raíz): redirige a `pages/index.html` para abrir directamente la vista de **Iniciar sesión** en GitHub Pages.
- `pages/index.html`: contiene el acceso unificado, la **Interfaz del Padre** (incluyendo galería **Dibujos**) y el **Espacio del Niño** (incluyendo **Conversa con tu mascota** y **Mis dibujos**).
- `pages/nino.html`: acceso directo al Espacio del Niño (`pages/index.html#nino`).
- `css/styles.css` · `js/main.js` · `assets/images/` (`mascota-activa.svg`, `mascota-aviso.svg`, `mascota-descanso.svg`) · `docs/criterios-diseno-ux.md` · `docs/cambios-ca.md` · `favicon.ico`.

## Despliegue en GitHub Pages
Settings → Pages → Deploy from a branch → `main` / `(root)`. La URL abre `index.html` y redirige a `pages/index.html` directamente en el inicio de sesión unificado.

## Datos de prueba, IA, Voz y Persistencia
- Cuenta demo: `padre@movikids.app` / `movikids1` (botón rápido **Entrar con demo** en la pantalla inicial, o crea una cuenta nueva con HU-01 → HU-09 → HU-04/HU-03 → HU-06).
- **Chat con la mascota (Gemini API):** en `Mi mascota`, el niño conversa mediante mensajes o chips rápidos con respuestas adaptadas a su edad (`gemini-3.5-flash-lite` / `gemini-4-hydrogen`) y moderación léxica preventiva.
- **Voz diferenciada por género (ElevenLabs API):** al nombrar o editar su mascota, el niño elige voz femenina (`nH81SxhcPaX89XdDlp2m`) o masculina (`94zOad0g7T7K4oa7zhDq`), con respaldo automático a voces estándar de ElevenLabs en plan gratuito (`EXAVITQu4vr4xnSDxMaL` / `TX3LPaxmHKxFdv7VOQHJ`) y síntesis del navegador si no hay red. El audio se corta de inmediato (`stopAudio()`) al cambiar de vista, modo o silenciar.
- **Descanso creativo y galerías:** al tocar a la mascota dormida o elegir `🎨 Dibujar`, el niño recorre los 4 pasos (*Descanso creativo* → *Capturar dibujo* → *Revisar captura* → *Dibujo guardado*), guardando sus paisajes tanto en **Mis dibujos** (niño) como en **Dibujos** (padre).
- **Persistencia e historial:** todos los datos y el tiempo real transcurrido (`lastTickAt`) se guardan en `localStorage` (`movikids_state_v1`), y la navegación soporta el botón *Atrás* del navegador (`History API`).
- Ver detalle de principios UX, heurísticas y diseño inclusivo en `docs/criterios-diseno-ux.md`.

## 30 HU core implementadas

### Padre (15 HU)
| HU | Dónde probarla |
|---|---|
| HU-01 Registro de cuenta del padre | Inicio → Crear cuenta |
| HU-02 Inicio de sesión del padre | Iniciar sesión |
| HU-03 Generación de código de vinculación | Perfil del niño o Dashboard → Generar código (4 dígitos, vence en 15 min) |
| HU-04 Registro del perfil del niño | Perfil del niño y selector `+ Añadir niño` (apodo ≤ 20, edad 4–9) |
| HU-06 Límite diario inicial al vincular | Paso "Elige el tiempo diario" (30 min–3 h, de 15 en 15) |
| HU-08 Modificar el límite diario | Control de tiempo → Aumentar / Reducir tiempo |
| HU-09 Consentimiento parental y aviso de privacidad | Paso previo al perfil y sección Privacidad |
| HU-10 Informe diario de actividad del padre | Inicio e Informes → Diario |
| HU-26 Pausa manual con aviso amable | Inicio → Pausar ahora / Reanudar |
| HU-27 Aviso al padre cuando termina la sesión | Notificaciones (activable y registro) |
| HU-28 Historial semanal de uso | Informes → Semanal (gráfico con texto alternativo) |
| HU-29 Responder solicitud de «un ratito más» | Inicio → Solicitud pendiente (Aprobar / Ahora no) |
| HU-32 Renovación diaria automática del tiempo | Control de tiempo → Simular medianoche |
| HU-39 Reglas del hogar visibles para el niño | Reglas del hogar (máx. 3) |
| HU-42 Elegir actividades sin pantalla permitidas | Reglas del hogar (mín. 2 activas) |

### Niño (15 HU)
| HU | Dónde probarla |
|---|---|
| HU-05 Ingreso de código de vinculación | Espacio del niño → Ingresa tu código de 4 dígitos |
| HU-07 Mascota inicial del niño | Espacio del niño → Nombrar mascota (3 estados) |
| HU-11 Monitoreo del tiempo restante | Espacio del niño → Mi mascota (tarjeta Tiempo restante) |
| HU-12 Aviso previo de cinco minutos (Fase 1) | Mi mascota → Simular / Ir a 5 min |
| HU-13 Atenuación progresiva de la pantalla (Fase 2) | Mi mascota → Agotar tiempo (atenuación visual suave) |
| HU-14 Cierre con la mascota (Fase 3) | Hora de descanso → Despedirme de la mascota |
| HU-15 Pantalla de descanso final | Descanso → Mascota durmiendo (`Zzz`) |
| HU-17 Calendario de racha | Mi racha (calendario mensual con `✓`, `×`, `—`) |
| HU-18 Puntos por racha | Mi mascota / Mi racha (+10 pts, +5 bonus desde el día 3) |
| HU-19 Mensaje de ánimo al no lograr la racha | Despedida → Hoy me costó terminar (conserva puntos) |
| HU-21 Pedir «un ratito más» | Aviso de 5 min → Pedir un ratito más (1 vez al día) |
| HU-36 Explicación del motivo del descanso | Aviso de 5 min y despedida ("Tus ojos necesitan descansar") |
| HU-37 Elegir una actividad sin pantalla | Descanso → Elegir actividad permitida o descansar sin elegir |
| HU-38 Aviso con voz suave de la mascota | Botón `♪ Escuchar` (respetando ajuste de Notificaciones) |
| HU-44 Avisos adaptados a la edad del niño | Mensajes y despedida diferenciados (4–5, 6–7 y 8–9 años) |

## Accesibilidad implementada
Enlace "Saltar al contenido", `lang="es"`, etiquetas `label` en todos los campos, mensajes de error con `role="alert"` y estados con `role="status"`, foco visible, navegación por teclado, `<dialog>` nativo para confirmaciones, texto alternativo en ilustraciones y gráfico semanal, contraste ≥ 4.5:1 y `prefers-reduced-motion`.
