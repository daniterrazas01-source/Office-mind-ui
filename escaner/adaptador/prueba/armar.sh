#!/bin/bash
# Compila el núcleo del adaptador para las pruebas. Requisitos: clang y lld. Uso: adaptador/prueba/armar.sh
set -euo pipefail
cd "$(dirname "$0")"
EXP=(mem texto trama nucleo_inicia nucleo_sensor nucleo_nitro nucleo_error nucleo_paso nucleo_falta nucleo_actividad)
clang++ --target=wasm32 -std=c++17 -Os -Wall -Wextra -Werror -mbulk-memory -nostdlib -fno-exceptions -fno-rtti -fno-threadsafe-statics \
  -Wl,--no-entry -Wl,--strip-all -Wl,--allow-undefined "${EXP[@]/#/-Wl,--export=}" -o nucleo.wasm ../sonda_adaptador/nucleo.cpp mentira.cpp
ls -l nucleo.wasm | awk '{print $5, "bytes"}'
