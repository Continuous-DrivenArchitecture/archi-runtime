#!/bin/sh
set -eu

exec xvfb-run --auto-servernum --server-args='-screen 0 1280x1024x24' \
  /opt/Archi/Archi -nosplash -consoleLog \
  -application com.archimatetool.commandline.app "$@"
