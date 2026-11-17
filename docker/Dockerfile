FROM debian:trixie-slim

ARG ARCHI_VERSION=5.11.0
ARG ARCHI_RELEASE_TAG=5_11
ARG ARCHI_SHA256=a13f4f058c16d8653c1307a145b9dd6bddd4226abc952f58c586c46d61db219e
ARG COARCHI_VERSION=0.9.8

LABEL org.opencontainers.image.title="archi-runtime" \
      org.opencontainers.image.source="https://github.com/Continuous-DrivenArchitecture/archi-runtime" \
      org.archi.version="${ARCHI_VERSION}" \
      org.coarchi.version="${COARCHI_VERSION}"

ENV HOME=/home/archi \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8
WORKDIR /opt/Archi

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates curl fonts-noto fontconfig libgtk-3-0 libx11-6 libxext6 libxi6 libxrender1 libxtst6 unzip xauth xvfb; \
    curl -fsSL "https://github.com/archimatetool/archi.io/releases/download/${ARCHI_RELEASE_TAG}/Archi-Linux64-${ARCHI_VERSION}.tgz" -o /tmp/archi.tgz; \
    echo "${ARCHI_SHA256}  /tmp/archi.tgz" | sha256sum -c -; \
    tar -xzf /tmp/archi.tgz --strip-components=1 -C /opt/Archi; \
    mkdir -p /opt/Archi/plugins; \
    curl -fsSL "https://www.archimatetool.com/downloads/coarchi/coArchi_${COARCHI_VERSION}.archiplugin" -o /tmp/coarchi.archiplugin; \
    unzip -q /tmp/coarchi.archiplugin -d /opt/Archi/plugins; \
    test -n "$(find /opt/Archi/plugins -iname '*modelrepository*' -print -quit)"; \
    apt-get purge -y --auto-remove curl unzip; \
    rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*; \
    mkdir -p /tmp/.X11-unix; chmod 1777 /tmp/.X11-unix; \
    useradd --create-home --uid 10001 --shell /usr/sbin/nologin archi; \
    chown -R archi:archi /opt/Archi /home/archi

COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/archi-runtime-entrypoint
USER archi
WORKDIR /workspace
ENTRYPOINT ["/usr/local/bin/archi-runtime-entrypoint"]
CMD ["-h"]
