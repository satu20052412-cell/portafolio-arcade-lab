# Refactorización del portafolio — Arcade Lab

Los archivos originales están respaldados en `../_respaldo_original/`.

## HTML (`parcial.html` e `INDEX.HTML`, idénticos)
- La sección **Videojuegos** se reorganizó así:
  - **Tarjetas de juego** (Ping-Pong, Fútbol y Cazador de Anomalías) con récord, nivel máximo, victorias y partidas leídos de `localStorage`.
  - **Cabina 2D** con una pantalla de inicio que muestra el objetivo y las reglas, y permite elegir el modo (1P vs IA / 2P local) y la dificultad de la IA. Al terminar aparece una pantalla de resultados con el nuevo récord (si lo hay), la opción de revancha y la de volver al menú.
  - **Cabina WebAR** que carga la escena A-Frame embebida, con pantallas de inicio, pausa y resultados.
- Se añadió la etiqueta `.sr-only`, que faltaba en la hoja de estilos. Por eso el texto "Abrir menú de navegación" se veía y causaba scroll horizontal en móvil.
- Ajustes menores: imágenes con `loading="lazy"`, encabezados de habilidades homogéneos (h3) y enlaces del menú actualizados.

## CSS
- `style/STYLE.CSS`:
  - Contenedores fluidos (`clamp`, `min()`) y grids con `minmax(min(100%, X), 1fr)`.
  - Sin scroll horizontal: `overflow-x: clip` y medidas relativas en orbes, anillos y glow.
  - Áreas táctiles de al menos 44 px en botones, enlaces y la hamburguesa.
  - Nuevos puntos de corte: 600, 420 y 1800 px.
- `style/arcade.css` (reescrito): tarjetas, superposiciones, cabina AR (520 px en escritorio y 400 px en móvil), pantalla completa nativa y alternativa CSS para iOS, y controles táctiles para dispositivos sin ratón.
  - El canvas y la superposición se apilan en una misma celda de grid. Así el canvas nunca se deforma (16:10) y la superposición agranda la pantalla cuando no cabe.

## JavaScript
| Archivo | Rol |
|---|---|
| `js/audio.js` | + sonidos: subir de nivel, derrota, escaneo, captura y teletransporte |
| `js/storage.js` | **Nuevo.** `ProgressStore`: récord, nivel, victorias, derrotas, partidas y extras por juego (si no hay almacenamiento, guarda en memoria) |
| `js/base-game.js` | **Nuevo.** Clase base: bucle con delta-time, estados, teclado que solo bloquea el scroll durante la partida, entrada táctil, partículas y banners |
| `js/pong.js` | Al mejor de 3 sets de 5 puntos. Cada set es un nivel: la pelota va más rápido, la paleta es más corta y hay un obstáculo móvil. La IA predice rebotes, con reacción y error según la dificultad |
| `js/soccer.js` | Torneo de 3 fases con Gol de Oro en caso de empate. Cada fase añade postes u obstáculos y hace más rápida la IA, que se posiciona detrás del balón y apunta con error |
| `js/arcade.js` | Gestor: tarjetas, menú, resultados, prefs, pausa automática al salir de vista, D-pad, fullscreen |
| `js/ar-game.js` | **Nuevo.** Carga A-Frame 1.6.0 bajo demanda. Componentes: `anomaly-manager`, `anomaly`, `anomaly-halo`, `anomaly-burst`, `starfield`, `scanner-cursor`, `hud-layout` y `key-look` |

## Controles
- **Ping-Pong:**
  - Modo 1P: el jugador usa W/S o las flechas.
  - Modo 2P: J1 usa W/S y J2 las flechas.
  - ESPACIO o P pausan y R reinicia.
- **Fútbol:**
  - J1 se mueve con W/A/S/D y patea con ESPACIO.
  - J2 se mueve con las flechas y patea con ENTER.
  - P o ESC pausan.
- **3D:**
  - Para mirar: arrastrar, girar el móvil, o usar W/A/S/D o las flechas.
  - Mantén la mira 1,2 s sobre una anomalía para capturarla. P pausa.
- Las flechas y la barra espaciadora solo se bloquean (`preventDefault`) mientras hay una partida activa. Fuera de ella, la página hace scroll con normalidad.

## Actualización: se quitó el Modelo 3D "Parcial 3er corte"
- Se eliminó la sección `#modelo-3d`, sus enlaces del menú y del footer, el script `js/model-3d.js` y el bloque CSS del visor. Las secciones volvieron a su numeración anterior.
- Los archivos del modelo se movieron a `../_quitado_modelo_3d/` por si quieres recuperarlos.
