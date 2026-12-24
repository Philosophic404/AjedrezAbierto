# Ajedrez Abierto

Entrenador personal de ajedrez para Linux y Windows x86-64. La versión 0.1.0 es una vista previa de escritorio en español, independiente de Lichess y de Mobile Maia. El ejecutable incorpora el tablero, el motor Stockfish 11 WASM y las reglas. Se puede jugar, entrenar y revisar partidas sin conexión ni cuenta.

## Descargas

- [Linux x86-64](dist/AjedrezAbierto-0.1.0-linux-x86_64.tar.gz)
- [Windows x64](dist/AjedrezAbierto-0.1.0-windows-x64.zip)
- [Sumas SHA-256](dist/SHA256SUMS.txt)

En Windows 10 actualizado o Windows 11, extrae el ZIP y abre **AjedrezAbierto.exe**. El ejecutable no está firmado. En Linux usa una distribución x86-64 con glibc 2.34 o posterior, libsqlite3.so.0 y xdg-open. Extrae el paquete y ejecuta lo siguiente desde la carpeta extraída.

```sh
chmod +x AjedrezAbierto
./AjedrezAbierto
```

El programa abre una pestaña en el navegador predeterminado. Mantén abierta la consola mientras lo usas. Si no aparece la pestaña, copia la dirección local de la consola en un navegador moderno con WebAssembly. Usa **Salir** para cerrar el proceso. Cerrar únicamente la pestaña deja el proceso activo. El puerto y la ruta cambian en cada arranque.

## Primer entrenamiento

1. Abre **Entrenar**. Selecciona una pieza y luego su destino. Puedes solicitar una pista o revelar la solución.
2. En **Jugar**, elige tu color y el nivel. Tras cuatro partidas sin ayudas en el mismo nivel y motor, el entrenador ajusta la dificultad en un paso si obtuviste al menos el 75 % o como máximo el 25 % de los puntos. Las partidas de menos de cuatro medias jugadas quedan fuera. Estos niveles son orientativos.
3. En **Partidas**, abre una partida terminada o importa un PGN individual de ajedrez estándar desde la posición inicial. Elige tu color antes de importarla. La opción **Desde Lichess** consulta hasta diez partidas públicas cuando la solicitas.
4. Pulsa **Buscar mi mayor error**. El programa recorre tus turnos a profundidad 8 con Stockfish, compara hasta tres alternativas y guarda un ejercicio si detecta una pérdida relevante. Una búsqueda corta puede pasar por alto ideas o rechazar líneas también válidas. Los valores de evaluación se muestran en peones desde tu perspectiva al analizar errores.
5. Consulta **Progreso** para ver tus intentos y exportar una copia JSON. Hay 13 ejercicios iniciales. Las posiciones extraídas de tus partidas amplían la colección. El repaso da prioridad a las tarjetas vencidas, a los temas con menos aciertos sin ayuda y a las posiciones personales. Una tarjeta que se resuelve con ayuda vuelve a vencer en diez minutos. Los intervalos sin ayuda son de 1, 3, 7, 14 y 30 días. Puedes seguir practicando antes del vencimiento.

## Perfil y conexión

El proceso escucha únicamente en 127.0.0.1. Guarda el perfil en SQLite mediante una revisión que detecta escrituras simultáneas. Usa una instancia por perfil y conserva copias periódicas. El límite de guardado es de 8 MiB por perfil. La copia JSON contiene datos personales de ajedrez sin cifrar. Restáurala solo desde un archivo de confianza.

- Linux guarda los datos en `~/.ajedrez-abierto.sqlite3`.
- Windows usa `%LOCALAPPDATA%\AjedrezAbierto.sqlite3`.

La consulta de Lichess envía el nombre público indicado y la dirección IP del dispositivo al servicio. El programa no utiliza credenciales ni envía el perfil. No hay sincronización automática entre equipos. Solo se admiten partidas terminadas para revisión. Respeta las [normas de juego limpio](https://lichess.org/page/fair-play).

## Maia-3 opcional

Los paquetes incluyen un adaptador UCI en Python. Los pesos y el entorno Python de Maia-3 se instalan por separado. Sigue las [instrucciones de CSSLab](https://github.com/CSSLab/maia3) y comprueba que el comando `maia3-5m` esté en el PATH de tu entorno. Descarga los pesos antes de desconectarte. Desde el directorio extraído, ejecuta `python3 maia.py` en Linux o `py maia.py` en Windows. El adaptador también acepta `--motor maia3-79m` o una ruta al ejecutable. La opción Maia aparece en **Jugar** cuando el adaptador establece comunicación. El análisis sigue usando Stockfish. Una partida pendiente con Maia requiere volver a arrancar con el adaptador.

## Publicación en GitHub

El paquete completo de desarrollo incluye la carpeta dist con ambos archivos compilados. Para crear un repositorio **público** nuevo en Philosophic404 y su versión preliminar mediante GitHub CLI, el propietario puede ejecutar `python3 tools/publicar.py` o `py tools/publicar.py` desde esa copia. El script requiere Git, GitHub CLI y la cuenta correcta. Si el repositorio ya existe, la creación se detiene sin sobrescribirlo.

## Desarrollo

La edición de escritorio utiliza C, JavaScript y WebAssembly. Incluye una implementación propia del perfil y de la programación de ejercicios. El documento [Plan inicial](docs/plan-inicial.md) describe la propuesta anterior para Android con Flutter y Mobile Maia. Ese port y el tutor conversacional siguen pendientes. Consulta [Arquitectura de escritorio](docs/escritorio.md) y [Licencias](NOTICE.md).

Para compilar ambas plataformas desde Linux x86-64 usa GCC 14, GNU binutils con soporte i386pep, libLLVM-19, GNU Make, Python 3.11 o posterior, y la biblioteca dinámica SQLite. Las pruebas de ajedrez usan Node.js 22 o posterior. Los archivos de los motores ya están incluidos.

```sh
make all
make test
python3 tools/package.py
```

El directorio `build/` recibe los ejecutables. El script de empaquetado escribe las descargas en `dist/`. En Windows puedes ejecutar la prueba local con `py tests/test_host.py ruta\AjedrezAbierto.exe`. La prueba visual opcional requiere Chromium y Playwright. Consulta las limitaciones de verificación en [el informe de pruebas](docs/pruebas.md).

Licencia del código propio **AGPL-3.0-only**. Se conservan las licencias y créditos de terceros.
