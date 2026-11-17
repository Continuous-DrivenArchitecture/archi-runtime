#!/bin/sh
set -eu

Xvfb :99 -screen 0 1280x1024x24 -nolisten tcp -ac &
XVFB_PID=$!

cleanup() {
  kill "$XVFB_PID" 2>/dev/null || true
  wait "$XVFB_PID" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

attempt=0
while [ ! -S /tmp/.X11-unix/X99 ]; do
  if ! kill -0 "$XVFB_PID" 2>/dev/null || [ "$attempt" -ge 50 ]; then
    echo "Xvfb did not become ready" >&2
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 0.1
done

DISPLAY=:99 /opt/Archi/Archi -nosplash -consoleLog \
  -application com.archimatetool.commandline.app "$@"
