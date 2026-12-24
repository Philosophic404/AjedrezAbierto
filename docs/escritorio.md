# Edición de escritorio 0.1.0

El cambio de prioridad hacia Linux y Windows motivó una implementación independiente de escritorio. El plan anterior describe el objetivo de Android y el diseño a largo plazo.

- **src/host.c** integra los recursos de solo lectura, abre el navegador y mantiene un servidor en la interfaz de bucle local. Cada inicio recibe un puerto efímero y una ruta aleatoria de 128 bits. Las peticiones que cambian datos comprueban Host, Origin y una cabecera adicional. El programa solo ofrece rutas registradas durante la compilación.
- **SQLite** conserva en una fila la instantánea JSON del perfil y su número de revisión. Se envían las escrituras en orden y se impide sobrescribir una revisión antigua. Las partidas, tarjetas, nivel, intentos y partida en curso se guardan al cambiar. La copia de seguridad es manual.
- **ui/coach.js** aplica chess.js para legalidad, PGN y notación. La prioridad de práctica usa la proporción suavizada de aciertos (aciertos + 2) / (intentos + 4), la fecha de vencimiento, el origen de la tarjeta y la posición inmediatamente anterior. El nivel se ajusta a partir del resultado acumulado. El aprendizaje de esta versión modifica el perfil y la programación.
- **ui/engine.js** controla un Web Worker independiente con Stockfish. Una navegación cancela la búsqueda. El análisis de un posible error compara las jugadas desde el mismo bando. Los mates se valoran por separado. Se guarda una posición por partida cuando hay una diferencia de al menos 120 centipeones y la mejor evaluación es de al menos −6 peones. En el ejercicio resultante se aceptan alternativas de las tres primeras líneas a un máximo de 40 centipeones, o mates en igual número de jugadas.
- **tools/maia.py** ejecuta un motor UCI opcional instalado por el usuario e intercambia movimientos con la aplicación por tuberías. Solo admite niveles numéricos y movimientos UCI. No escucha en la red.
- **tools/winbuild.py** usa GCC con ABI de Microsoft y caracteres anchos de 16 bits, el ensamblador COFF de LLVM y el enlazador PE de GNU. Genera archivos de importación temporales para las DLL del sistema. El binario distribuido se enlaza con las bibliotecas del sistema operativo.

## Siguientes hitos

1. Verificar la interfaz en equipos físicos con Linux y Windows y evaluar el motor Maia con sus pesos originales.
2. Ampliar la detección de temas tácticos y validar soluciones alternativas con más profundidad.
3. Mejorar la importación incremental y la migración del perfil entre plataformas.
4. Desarrollar el port Android, comparar los modelos Maia y medir batería, temperatura y memoria.
