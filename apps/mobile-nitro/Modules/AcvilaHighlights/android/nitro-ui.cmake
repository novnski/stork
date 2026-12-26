set(ACVILAH_LEXER "${CMAKE_CURRENT_LIST_DIR}/../lexer")

add_library(AcvilaHighlightsLexer STATIC
  "${ACVILAH_LEXER}/acvila_highlights.c"
  "${ACVILAH_LEXER}/Vendor/highlights/highlights.c"
  "${ACVILAH_LEXER}/Vendor/wasm2c/wasm-rt-impl.c"
  "${ACVILAH_LEXER}/Vendor/wasm2c/wasm-rt-mem-impl.c"
)

set_target_properties(AcvilaHighlightsLexer PROPERTIES
  C_STANDARD 99
  C_EXTENSIONS ON
)

target_include_directories(AcvilaHighlightsLexer
  PUBLIC "${ACVILAH_LEXER}/include"
  PRIVATE
    "${ACVILAH_LEXER}"
    "${ACVILAH_LEXER}/Vendor"
    "${ACVILAH_LEXER}/Vendor/highlights"
    "${ACVILAH_LEXER}/Vendor/wasm2c"
)

# Plain malloc memory with explicit bounds checks: no guard-page signal handlers competing with ART.
target_compile_definitions(AcvilaHighlightsLexer PRIVATE
  WASM_RT_USE_MMAP=0
  WASM_RT_MEMCHECK_BOUNDS_CHECK=1
  WASM_RT_SKIP_SIGNAL_RECOVERY=1
)

# Generated lexers are several times slower unoptimized, so Debug builds use -O2 too.
target_compile_options(AcvilaHighlightsLexer PRIVATE -O2)

target_link_libraries(AcvilaHighlights AcvilaHighlightsLexer)
