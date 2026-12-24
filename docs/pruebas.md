# Verificación de la versión 0.1.0

Se realizaron las siguientes comprobaciones en Debian x86-64.

| Prueba | Resultado |
|---|---|
| Compilación con GCC para Linux | Correcta |
| Compilación cruzada para Windows x64 | Formato PE32+, importaciones y recursos comprobados |
| Ejecución del host Linux | Acceso local, consulta de todos los recursos, SQLite, recuperación tras reiniciar y control de revisiones correctos |
| Reglas y ejercicios | Los 13 ejercicios tienen soluciones legales. Se comprobaron la promoción, el enroque, la captura al paso y dos mates con Stockfish |
| Flujo sin interfaz gráfica | Partida, pista, deshacer, importación PGN, análisis, creación de ejercicio, estadísticas y filtrado de datos simulados de Lichess |
| Adaptador UCI de Maia | Protocolo verificado con un motor simulado |

Quedan pendientes la ejecución del programa en un equipo Windows, la comprobación visual en un navegador real, la importación en vivo desde Lichess y las pruebas con pesos reales de Maia. El ejecutable de Windows carece de firma digital. Los paquetes se entregan como vista previa.

Para probar en una estación con Chromium y Playwright, ejecuta `python3 tests/ui_smoke.py` desde la raíz tras compilar Linux. El script usa un perfil temporal. En Windows, `py tests/test_host.py build\AjedrezAbierto.exe` ejecuta la prueba del proceso sin abrir un navegador desde la carpeta del código fuente con el ejecutable en build.
