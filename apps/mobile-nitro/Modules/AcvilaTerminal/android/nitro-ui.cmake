set(ACVILA_REPO_ROOT "${CMAKE_CURRENT_LIST_DIR}/../../../../..")
set(ACVILA_GHOSTTY_JNILIBS "${ACVILA_REPO_ROOT}/apps/mobile/modules/acvila-terminal/android/src/main/jniLibs")

add_library(acvila-ghostty-vt SHARED IMPORTED)
set_target_properties(
  acvila-ghostty-vt
  PROPERTIES IMPORTED_LOCATION "${ACVILA_GHOSTTY_JNILIBS}/${ANDROID_ABI}/libghostty-vt.so"
)

target_include_directories(
  AcvilaTerminal
  PRIVATE "${ACVILA_REPO_ROOT}/native/libghostty-vt/include"
)

target_link_libraries(AcvilaTerminal acvila-ghostty-vt log)

# AcvilaTerminal is linked into NitroUIRuntime as a STATIC archive without --whole-archive,
# so lld drops AcvilaTerminalJni.cpp.o because its Java_* JNI exports are only resolved via dlsym.
target_sources(
  NitroUIRuntime
  PRIVATE "${CMAKE_CURRENT_LIST_DIR}/src/main/cpp/AcvilaTerminalJni.cpp"
)
target_include_directories(
  NitroUIRuntime
  PRIVATE "${ACVILA_REPO_ROOT}/native/libghostty-vt/include"
)
target_link_libraries(NitroUIRuntime PRIVATE acvila-ghostty-vt log)
