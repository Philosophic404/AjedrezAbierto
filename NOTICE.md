# Créditos y fuentes correspondientes

La aplicación Ajedrez Abierto 0.1.0 se distribuye bajo GNU Affero General Public License, versión 3 solamente. El código propio está en src, ui, tools y tests. El archivo LICENSE contiene las condiciones. El paquete de cada plataforma incluye una copia de los fuentes del entrenador y sus instrucciones de compilación en Fuente.zip.

## Stockfish.js

Incluye sin modificar los archivos src/stockfish.js y src/stockfish.wasm de [nmrugg/stockfish.js, revisión 2b87d5d16a613f3ce05b1dd0bbb58465501ed30a](https://github.com/nmrugg/stockfish.js/tree/2b87d5d16a613f3ce05b1dd0bbb58465501ed30a) de la rama Stockfish11. El motor se identifica como Stockfish 11 WASM. Créditos a los desarrolladores de Stockfish, T. Romstad, M. Costalba, J. Kiiski, G. Linscott, D. Dugovic, F. Fichter, N. Fiekas, Chess.com, Nathan Rugg y demás colaboradores. Su licencia GPL v3 se encuentra en ui/vendor/Stockfish.LICENSE.

[Descargar el código fuente correspondiente, incluido el sistema de compilación del motor](https://github.com/nmrugg/stockfish.js/archive/2b87d5d16a613f3ce05b1dd0bbb58465501ed30a.zip). Los identificadores Git de los dos archivos son 771576a35850c732bc2be88a92ca32d9cd0faabe y 9bfd5fe74b7177c0b4e68a8ebc81838622bdd1d7.

## Reglas y tipografía

- [chess.js v0.13.4](https://github.com/jhlywa/chess.js/tree/v0.13.4), Jeff Hlywa y colaboradores. Implementación original bajo BSD de dos cláusulas. Texto en ui/vendor/chess.LICENSE.
- [DejaVu Sans](https://dejavu-fonts.github.io/), glifos de ajedrez U+2654 a U+265F en un subconjunto llamado Figuras.ttf, preparado con fontTools. Aviso Bitstream Vera y cambios de DejaVu en ui/vendor/Figuras.LICENSE.

## Componentes externos

El adaptador opcional permite comunicarse con [Maia-3 de CSSLab](https://github.com/CSSLab/maia3) mediante UCI. El usuario proporciona ese programa y sus modelos. La importación voluntaria utiliza la [API pública de Lichess](https://lichess.org/api). SQLite se carga desde el sistema. Este proyecto independiente no está afiliado a ninguno de esos proyectos.
