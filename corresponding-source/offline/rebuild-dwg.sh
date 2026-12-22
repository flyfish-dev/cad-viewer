#!/bin/sh
# Run from the root of a fresh libredwg-web 0.7.9 checkout.
set -eu
patchfile="$(cd "$(dirname "$0")" && pwd)/dwg.patch"
test -f bindings/javascript/embind/binding_common.cpp
test ! -e build-wasm
export GIT_CEILING_DIRECTORIES="$PWD"
git apply --check "$patchfile"
git apply "$patchfile"
node -p 'require("./bindings/javascript/package.json").version' > .tarball-version
if [ ! -f configure ]; then
  autoreconf -f --install --symlink -I m4
fi
mkdir build-wasm
cd build-wasm
emconfigure ../configure --host=wasm32-unknown-emscripten \
  CFLAGS="-Oz -sUSE_ZLIB=1 -DNDEBUG" CC=emcc --enable-release --enable-debug \
  --disable-docs --disable-write --disable-python --disable-bindings \
  --disable-shared --disable-json
# The target configuration cannot execute the printf size test.
emmake make -C src -j3 CPPFLAGS='-DPRI_SIZE_T_MODIFIER=\"z\"'
include=../bindings/javascript/embind
cp "$include/binding_dynapi.cpp" "$include/binding_ent.cpp" .
em++ "$include/binding_common.cpp" binding_dynapi.cpp binding_ent.cpp \
  "$include/binding_enum.cpp" "$include/binding_func.cpp" src/*.o \
  -Oz -lembind -sUSE_ZLIB=1 -std=c++17 -Isrc -I../src -I../include -I"$include" \
  -o libredwg-web.js -sDYNAMIC_EXECUTION=0 -sALLOW_MEMORY_GROWTH=1 \
  -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sMALLOC=mimalloc \
  -sEXPORT_ES6=1 -sMODULARIZE=1 -sEXPORT_NAME=createModule \
  -sINCOMING_MODULE_JS_API=locateFile,wasmBinary,print,printErr,onAbort,onRuntimeInitialized \
  -sEXPORTED_RUNTIME_METHODS=FS,ENV,ccall,cwrap,UTF8ToString,stringToNewUTF8,setValue
