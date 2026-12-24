# Entrenador personal de ajedrez adaptativo
**Propuesta técnica y hoja de ruta | 19 de diciembre de 2026**

## 1. Decisión técnica (ADR-001)

Crear un fork independiente de Mobile Maia Stable (v2.8.0 como candidato inicial), con marca, identificador Android y clave propios. Reutilizar su bucle de juego, reglas, motores, revisión y PGN. Incorporar selectivamente patrones y módulos de Lichess Mobile para networking, sincronización y separación de responsabilidades, sin importar su cliente completo. Mantener AGPL-3.0-only y atribuciones de cada dependencia. Confirmar tag, SHA, licencias y toolchain exactos antes del primer build.

No se creó un repositorio, instaló un APK ni ejecutó una compilación en esta investigación. Las decisiones, métricas y plazos siguientes son una propuesta, no resultados medidos.

| Criterio | Lichess Mobile | Mobile Maia |
|---|---|---|
| Repositorio | lichess-org/mobile | Dash1971/maia-chess-android |
| Framework | Flutter/Dart; Android/iOS | Flutter/Dart; Android/Kotlin |
| Licencia | GPL-3.0 | AGPL-3.0-only |
| Componentes | Riverpod/Freezed, binding, API HTTP/WS, SQLite, Stockfish, Lc0 | Controladores de juego, árbol, PGN, revisión, SQLite desde 2.8, checkpoint JSON, ONNX nativo, Stockfish |
| Motor humano | Lc0 y soporte para Maia anterior; hay una solicitud Maia-3, no se confirmó integración de esta versión | Maia-3 79M ONNX; pruebas y procedencia documentadas |
| Offline | Funciones locales; cliente de un servicio en línea | Juego y análisis sin red; APK estable no solicita Internet |
| Coste de adaptación | Desacoplar cuenta, red, servicios y añadir Maia-3 | Separar partes de main.dart, añadir perfil, pedagogía y sincronización |
| Desktop | Sin garantía de port nativo | Sin garantía de port nativo; interfaces de motores necesarias |

### Archivos upstream que hay que revisar
- Mobile Maia: lib/main.dart, lib/src/game_controller*.dart, play.dart, game_presentation.dart, analysis_board.dart, review.dart, native_tree.dart, session_*, pgn_*, endgame_drills.dart, android/app/src/main/kotlin, pubspec.yaml, MODEL_PROVENANCE.md, THIRD_PARTY_NOTICES.md, docs/ARCHITECTURE.md.
- Lichess Mobile: lib/src/model/, service/, network/, db/, binding.dart; AGENTS.md y pubspec.yaml. Riverpod y capas testables como referencias.
- Evitar editar todo el código upstream de golpe: adaptar detrás de interfaces y conservar un registro de commits y parches.

## 2. Diseño por capas (ADR-002)

Flutter (Material 3, diseño propio, español inicial) → casos de uso → dominio Dart puro → interfaces → adaptadores nativos y persistencia.

```text
lib/src/
  coach/
    domain/          # perfil, evidencias, habilidades, algoritmo adaptativo
    application/     # análisis, diagnóstico, ejercicios, planificación
    presentation/    # Hoy, Entrenar, Progreso, Biblioteca, Ajustes
    ports/           # engine, repository, clock, sync
    infrastructure/  # adaptadores de servicios y SQLite
  ...                # juego/revisión/PGN existentes, sin duplicar reglas
test/coach/         # unitarios, fixtures, integración
tool/               # exportación/verificación modelos y scripts
docs/adr/           # decisiones y registro de procedencia
```

Interfaces conceptuales:
- ChessRules: legalMoves(position), applyMove, parsePgn, fen.
- EvaluationEngine: analyze(position, nodeBudget, multiPv), cancel(jobId). Stockfish devuelve score tipado cp/mate, PV, profundidad y versión.
- HumanMoveModel: predict(position, history, selfRating, opponentRating), sample(temperature, topP, seed). Maia devuelve probabilidades sobre movimientos legales.
- PlayerRepository: appendEvidence, getProfile, recordAttempt, transaction, exportBackup.
- GameSource: readCompletedGames(cursor), resumableImport.
- CoachPlanner: diagnose, selectExercise, updateMastery, calibrateOpponent.

La capa pedagógica no importa Flutter, Kotlin, ni clientes HTTP. El ajedrez estándar es el MVP. El dominio puede probarse sin un motor real mediante fixtures. Cada inferencia se asocia a identificadores de partida y posición; descartar resultados tardíos después de navegar, deshacer o cancelar.

## 3. Motores
Stockfish (GPL-3.0): reutilizar multistockfish en Android; UCI por stdin/stdout en Linux/Windows. Evaluar cada posición antes del turno y la jugada efectuada con presupuesto comparable, perspectiva del jugador y profundidad suficiente. Manejar mates por separado; convertir score a probabilidad WDL cuando el motor lo permita, sin presentar centipeones como probabilidad universal. Analizar pocas posiciones con MultiPV y verificar las críticas con más nodos. Cachear por posición, historial pertinente, versión/red NNUE, opciones y presupuesto.

Maia-3 (AGPL-3.0): mantener el ONNX 79M upstream (316,034,244 bytes, ~301 MiB) para el primer build; su tamaño no equivale al consumo RAM ni al APK final. Maia-3 permite modelos 5M, 23M y 79M. Validar exportación, fixtures de paridad con PyTorch, máscaras legales, historial y calibración antes de introducir variantes ligera/balanceada. No asumir soporte NNAPI/GPU ni cuantización equivalente sin medir. Mantener el perfil aprendido separado de los pesos congelados.

En Android usar los puentes Kotlin/ONNX existentes y colas cancelables, limitar concurrencia, suspender análisis cuando está en segundo plano o entra en modo de ahorro térmico. En desktop probar ONNX Runtime CPU mediante FFI o puente nativo, y como prototipo el motor UCI Python de Maia-3 (requiere empaquetado, no sería una dependencia obligatoria del usuario final). UCI no garantiza acceso a distribución completa de jugadas: verificar protocolo/datos antes de elegir adaptador.

## 4. Memoria persistente (ADR-003)
Conservar las tablas y recuperación de juego upstream. Añadir esquema versionado del entrenador; IDs estables, migraciones transaccionales, claves foráneas y backups verificables. No reemplazar silenciosamente partidas ni duplicar PGN. Fechas UTC y origen explícito.

| Entidad | Campos principales |
|---|---|
| coach_profile | id, created_at, preferences, profile_version |
| game_link | id, source, external_id, game_id, fingerprint, user_color, tempo, result, status |
| analysis_job | id, game_id, config_hash, state, cursor, retry_count |
| analysis_position | game_id, ply, fen, move_uci, context_hash, before_score, played_score, best_pv, mate, engine_version, nodes |
| evidence | id, position_id, skill_id, outcome, confidence, reason, detector_version |
| skill_state | profile_id, skill_id, alpha, beta, evidence_count, last_seen, version |
| exercise | id, source_position, skill_id, solution_tree, verified_alternatives, difficulty, due_at |
| attempt | exercise_id, timestamp, result, attempts, hints, elapsed_ms, difficulty |
| training_session | id, started_at, duration, planned_items, completed_items |
| rating_snapshot | timestamp, source, time_control, estimate, uncertainty |
| sync_state | user, source, cursor, last_success, error |

Un juego de Lichess debe tener unique(source, external_id). Para PGN manual, hash de partida normalizada incluyendo metadatos adecuados; advertir posibles coincidencias antes de descartar. No mezclar variantes de análisis con jugadas reales. El Elo de Lichess permanece separado de la fuerza estimada del entrenamiento. La base es local; exportar PGN más backup versionado de perfil, intentos, ejercicios y datos necesarios para restaurarlo. No exportar credenciales. Permitir eliminar cuenta vinculada, historial o perfil según decisión expresa; borrar tokens al desvincular.

## 5. Bucle pedagógico
1. Importar últimas 30 partidas terminadas o jugar localmente; respetar color, ritmo y datos de reloj desconocidos.
2. Stockfish identifica decisiones críticas. Aplicar heurísticas para etiquetar temas (pieza colgada, mate, doble ataque, clavada, final, desarrollo, seguridad del rey), comprobar con secuencias legales y no atribuir causas psicológicas a partir de pérdidas de evaluación.
3. Contrastar Maia para estimar dificultad humana de un movimiento; una jugada popular no implica que sea buena. En el MVP priorizar pocos detectores verificables y permitir marcar etiqueta incorrecta.
4. Actualizar perfil por habilidad con un Beta(2,2) inicial; observación x ∈ [0,1], peso w según calidad, novedad y uso de pistas; alpha += w*x; beta += w*(1-x). Media alpha/(alpha+beta) y evidencia efectiva; mostrar incertidumbre y no declarar debilidad por una sola partida. Añadir ventanas temporales o decaimiento solo tras validar su efecto.
5. Priorizar habilidades con errores frecuentes, coste para la partida, necesidad de repaso y confianza. Reservar parte de la sesión para transferencia de aprendizaje mediante posiciones nuevas.
6. Generar un ejercicio desde la posición ANTES de la decisión, no después. Verificar respuestas alternativas y defensa rival con Stockfish; si hay soluciones ambiguas, aceptar todas las razonables o excluir ejercicio. Para conceptos posicionales no exigir únicamente una PV.
7. Repaso adaptativo: tras acierto sin pistas programar inicialmente 1, 3, 7, 14, 30 días; tras fallo volver a corto plazo. Ajustar con datos reales, evitar memorizar solo la misma FEN.
8. Registrar resultados y reevaluar. Plan diario configurable (ejemplo 20 min: 5 repaso, 10 práctica específica, 5 revisión).

### Rival adaptativo
Maia ajusta nivel condicionado, no un Elo competitivo garantizado. Iniciar con la puntuación de Lichess del ritmo elegido o una sesión diagnóstica; si no hay datos usar una opción elegida por usuario. Después de una ventana provisional de 10 partidas completas con ritmo comparable, ajustar como máximo 50 puntos por ventana; evaluar resultado, calidad y pistas, con objetivo de práctica cercano al 50% de puntuación (modos desafío y maestro distintos). No variar parámetros durante una partida normal ni aumentar solo por victorias. Calibrar contra resultados reales y reportar incertidumbre. Rango de selección mostrado por Mobile Maia: 600–2600, no equivale exactamente al rating de Lichess.
- Igual: dificultad calibrada.
- Desafío: ligeramente superior.
- Contrincante: posiciones iniciales de debilidades y respuestas humanas razonables.
- Maestro: pistas opcionales y retrospectiva en partidas locales.
- Espejo: fase avanzada; reponderar probabilidades por preferencias aprendidas (aperturas y rasgos de posición), con suavizado, validación temporal en partidas nuevas y fallback al modelo original; no entrenar 79M en el móvil.

### Explicaciones
Primero plantillas verificables en español: concepto, amenaza, variante legal breve, comparación de alternativas, ejercicio. LLM local opcional en versiones posteriores: recibe contexto estructurado del motor; valida SAN/variantes y evita inventar evaluación. No requiere API comercial. Los pesos y runtime del LLM necesitarán auditoría de licencia y mediciones separadas.

## 6. Sincronización opcional (ADR-004)
Sin servidor propio obligatorio. Inicial: importación manual PGN sin red. Posterior: HTTPS a API oficial Lichess, /api/games/user/{username}?finished=true&ongoing=false, NDJSON o PGN; importar únicamente partidas terminadas verificando status. Sin autenticación para partidas públicas cuando el endpoint lo permita; OAuth2 Authorization Code + PKCE S256 para funciones de cuenta requeridas, token en almacenamiento seguro de plataforma, sin secreto embebido y sin dependencia de token de refresco. Filtrar ajedrez estándar y registrar unsupported sin corrupción. Una sola petición simultánea, backoff y espera de al menos un minuto tras 429. Descarga incremental con cursor temporal solapado, límites de lotes y deduplicación; avanzar cursor solo tras transacción satisfactoria. Reintentar cortes y no bloquear entrenamiento.

Propuesta: dos flavors/distribuciones, Offline sin permiso INTERNET (importación PGN), Connected con sincronización activada solo por el usuario; no telemetría. No usar streaming de partidas activas, APIs para jugar, overlay ni recomendaciones para partidas competitivas en curso. Lichess no es respaldo del perfil: respaldos locales explícitos, sincronización entre dispositivos como fase separada, opcional y cifrada.

## 7. Android y escritorio
Android ARM64 primero, tablets y rotación. Probar en teléfono y tableta de referencia; registrar motor, ABI, modelo, RAM, temperatura, tiempo de respuesta, batería y tamaño instalado. Usar aislamiento de cálculo y prioridad a la partida.
Flutter/Dart, SQLite (sqflite en Android, sqflite_common_ffi como candidato escritorio), UCI de Stockfish en Linux/Windows, ONNX Runtime CPU y adaptadores de archivos/credenciales; desacoplar Android MethodChannel. Publicar escritorio solo después de pruebas de plugins, drivers y binarios. Linux/Windows CI desde la extracción del dominio, no al final. No asumir aceleración gráfica: el diseño debe ser CPU-first.

## 8. Hoja de ruta
Esfuerzo orientativo para una persona desarrollando de forma continua; no presupuesto ni promesa de calendario.

| Fase | Esfuerzo estimado | Resultado y criterio de salida |
|---|---|---|
| 0.1 Base | 1–2 semanas | Fork fijado a SHA, nombre/ID propio, reproducir build y pruebas, APK firmado e instalable junto al original. Jugar y revisar en avión. |
| 0.2 Datos | 2–3 semanas | Eventos del juego, importación PGN, tablas coach, migraciones/backup; reinicio sin pérdidas ni duplicados. |
| 0.3 Diagnóstico | 2–4 semanas | Cola de análisis, etiquetado inicial, perfil y explicación basada en evidencia; corpus anotado de referencia. |
| 0.4 Ejercicios | 2–4 semanas | Ejercicios propios, soluciones alternativas, repaso y plan diario; ninguna solución ilegal en fixtures. |
| 0.5 Adaptación | 2–3 semanas | Calibración Maia, modos igual/desafío y tendencia; simulación de cambios graduados y evaluación en partidas nuevas. |
| 0.6 Conectada | 1–3 semanas | OAuth/importación incremental opcional; tests 429, desconexión, expiración, duplicados y partidas activas excluidas. |
| 0.7 Desktop | 3–6 semanas | Linux y Windows, UI adaptable, motores CPU y pruebas equivalentes; exportación/importación de perfil. |
| 1.0 | 2–4 semanas adicionales | QA y releases reproducibles; tutor avanzado/LLM y espejo solo si cumplen validaciones de calidad y hardware. |

MVP útil: fases 0.1–0.4 (7–13 semanas orientativas). Optar por una entrega vertical de 0.1 + primera evidencia coach antes de refactorizar módulos completos.

### Primer backlog (10 tareas)
1. Verificar tag/commit v2.8.0, .fvmrc, Gradle/NDK/JDK, LFS, hashes y licencias.
2. Crear fork; upstream remoto; branch base estable y feature/coach.
3. Compilar upstream sin modificar; guardar logs y pruebas.
4. Cambiar applicationId, icono/marca original, nombre y firma propia.
5. Reproducir partida/revisión offline; fijar fixtures de migración.
6. Extraer contratos EvaluationEngine y HumanMoveModel con fakes.
7. Crear esquema coach y migraciones en SQLite manteniendo almacenamiento existente.
8. Conectar evento de partida terminada y cola de análisis recuperable.
9. Implementar una etiqueta táctica verificable y primera ficha de evidencia.
10. Añadir pantalla Hoy con ejercicio propio, registrar intento y reiniciar sin perderlo.

## 9. QA y distribución
- Reglas: enroques, promociones, captura al paso, repetición, mate/ahogado, posiciones FEN con historial y PGN con variantes.
- Motor: UCI handshake, cancelación, timeout, outputs tardíos, perspectiva negra/blanca, cp vs mate, paridad ONNX y filtrado legal.
- Persistencia: cierre abrupto, upgrade desde upstream, backup/restore, colisiones, migraciones repetibles.
- Pedagogía: corpus de posiciones anotadas, etiquetas con revisión humana; medir precisión/recall por tema, aciertos sin pistas en posiciones nuevas, retención y abandono. No garantizar crecimiento de Elo.
- Rendimiento: objetivos de aceptación propuestos p95 réplica Maia ≤2 s (medido sin pausas humanas) en dispositivos de referencia, UI sin congelación, análisis cancelable, sin crashes ni corrupción; establecer límites de RAM/temperatura después del benchmark. Si 79M falla, probar 5M/23M.
- Privacidad: sin permisos extra innecesarios, offline desde primera instalación, reproducir con Wi-Fi/datos desactivados; ningún token en logs, backups o repo.
- Distribución: APK firmado, checksums, documentación de compilación/lockfiles/modelos exactos, reproducibilidad Linux. F-Droid como objetivo, no aprobación garantizada. Auditar todas las licencias y assets, incluidas redes NNUE, modelos, fuentes, piezas y sonidos; retirar activos no libres y marcas que sugieran afiliación. Conservar copyrights y fuentes correspondientes; AGPL exige ofrecer código correspondiente de versiones modificadas utilizadas por usuarios a través de red cuando aplica. No consejo legal definitivo.

## 10. Fuentes primarias consultadas
- Lichess Mobile: https://github.com/lichess-org/mobile
- Arquitectura oficial: https://github.com/lichess-org/mobile/blob/main/AGENTS.md
- Dependencias: https://github.com/lichess-org/mobile/blob/main/pubspec.yaml
- Solicitud Maia-3: https://github.com/lichess-org/mobile/issues/3753
- Lichess Lc0: https://github.com/lichess-org/dart-lc0
- Mobile Maia: https://github.com/Dash1971/maia-chess-android
- Arquitectura: https://github.com/Dash1971/maia-chess-android/blob/main/docs/ARCHITECTURE.md
- Dependencias: https://github.com/Dash1971/maia-chess-android/blob/main/pubspec.yaml
- Ajustes Maia: https://github.com/Dash1971/maia-chess-android/blob/main/docs/MAIA_SETTINGS.md
- Procedencia: https://github.com/Dash1971/maia-chess-android/blob/main/MODEL_PROVENANCE.md
- Privacidad: https://github.com/Dash1971/maia-chess-android/blob/main/PRIVACY.md
- Compilación: https://github.com/Dash1971/maia-chess-android/blob/main/docs/BUILD_YOUR_OWN_APK.md
- Builds reproducibles: https://github.com/Dash1971/maia-chess-android/blob/main/REPRODUCIBLE_BUILDS.md
- Maia-3 y modelos: https://github.com/CSSLab/maia3
- Pesos originales 79M: https://huggingface.co/UofTCSSLab/Maia3-79M
- Stockfish: https://github.com/official-stockfish/Stockfish
- Multistockfish: https://pub.dev/packages/multistockfish
- API: https://lichess.org/api
- Especificación API: https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml
- API Tips: https://lichess.org/page/api-tips
- Fair Play: https://lichess.org/page/fair-play

**Alcance de verificación:** inspección de documentación y manifiestos públicos vía GitHub y web. No mediciones de rendimiento, compilación ni auditoría integral de cada archivo. Las versiones indicadas reflejan lo consultado; fijar un commit reproducible en la fase 0.1.
