# Créditos y licencias de los datos

| Qué | De dónde | Licencia | Qué se cambió |
|---|---|---|---|
| `app/datos/senales/*.json`: datos propios de cada marca y modelo | [OBDb](https://github.com/OBDb) y sus colaboradores | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es) | Se agruparon por marca, se quitaron repetidos y se tradujeron los nombres. En General Motors se corrigieron las fórmulas de knock, vida del aceite e inyectores (el porqué está en `herramientas/armar_datos.mjs`). Estos archivos conservan la misma licencia. |
| `app/datos/dtc.json`: códigos genéricos | [OBDex](https://github.com/foerbsnavi/OBDex) | CC0 1.0 | Títulos traducidos por reglas |
| `app/datos/dtc_marca.json`: códigos por marca | [dtc-database](https://github.com/Wal33D/dtc-database), © 2024 Waleed Judah | MIT | Solo los que no son genéricos; títulos traducidos por reglas |
| Parte de las direcciones de `app/motor/modulos.js` | [opendbc](https://github.com/commaai/opendbc), © 2020 comma.ai | MIT | |
| `app/datos/senales/gm_clase2.json`, códigos C de GM y `app/motor/gm.js` | Escritos aquí (`herramientas/gm.mjs`). Los números y escalas se verificaron contra [PcmHammer](https://github.com/LegacyNsfw/PcmHacks), la numeración de módulos contra ese mismo proyecto y [opendash](https://github.com/PabloSoage/opendash), y los códigos contra varias listas públicas de servicio | Son datos técnicos, no se copió código ni textos | |
| `app/fuentes/` | [Barlow](https://github.com/jpt/barlow), Jeremy Tribby | OFL 1.1 | |

OBDb pide que quien vaya a **lanzar un producto** con sus datos les avise antes: obdb@clutch.engineering.

Las licencias MIT de dtc-database y opendbc exigen conservar este aviso: *"Permission is hereby granted, free of charge,
to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the
Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject
to the following conditions: The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN
NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE."*
