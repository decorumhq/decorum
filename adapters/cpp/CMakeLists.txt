cmake_minimum_required(VERSION 3.21)
project(decorum LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()

# The texts in the code are UTF-8.
add_compile_options($<$<CXX_COMPILER_ID:MSVC>:/utf-8>)

# `lake exe render` decides which files there are.
file(GLOB DECORUM_CORE CONFIGURE_DEPENDS src/core/*.cpp)
add_library(decorum ${DECORUM_CORE} src/json.cpp src/place.cpp src/prelude.cpp)
target_include_directories(decorum PRIVATE src)

if(PROJECT_IS_TOP_LEVEL)
  # At /W4, MSVC also complains if an inner variable has the name of an outer one.
  set(DECORUM_WARNINGS $<IF:$<CXX_COMPILER_ID:MSVC>,/W3;/WX,-Wall;-Wextra;-Werror>)
  target_compile_options(decorum PRIVATE ${DECORUM_WARNINGS})

  enable_testing()
  file(GLOB DECORUM_CASES CONFIGURE_DEPENDS test/cases/*.cpp)
  add_executable(replay test/replay.cpp ${DECORUM_CASES})
  target_include_directories(replay PRIVATE src test)
  target_compile_options(replay PRIVATE ${DECORUM_WARNINGS})
  find_package(Threads REQUIRED)
  target_link_libraries(replay PRIVATE decorum Threads::Threads)
  add_test(NAME replay COMMAND replay --stored ${CMAKE_CURRENT_SOURCE_DIR}/../../conformance)
endif()
