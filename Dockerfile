ARG ERP_IMAGE=docker-mirror.liara.ir/frappe/erpnext:v15.129.3@sha256:eb366a6ad9770aebf7bee7508077aafa3477f69358207aa7625afaf68bc08a45
FROM ${ERP_IMAGE}
LABEL org.opencontainers.image.source="https://github.com/trehsan1-creator/farzamnexterp"

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends mariadb-server redis-server \
    && rm -rf /var/lib/apt/lists/*
COPY deployment/start.sh /opt/farzam/start.sh
COPY deployment/nginx.sh /opt/farzam/bin/nginx
COPY deployment/start-demo.sh /opt/farzam/start-demo.sh
COPY deployment/configure.py /opt/farzam/configure.py
RUN chmod 755 /opt/farzam/start.sh /opt/farzam/bin/nginx /opt/farzam/start-demo.sh \
    && sed -Ei 's@^[[:space:]]*error_log[[:space:]]+/var/log/nginx/error.log.*;@error_log stderr;@; s@^[[:space:]]*access_log[[:space:]]+/var/log/nginx/access.log.*;@access_log off;@' /etc/nginx/nginx.conf
ENV PATH="/opt/farzam/bin:${PATH}" FARZAM_ERP_VERSION=15.129.3 FARZAM_LOW_MEMORY=1
ENTRYPOINT ["/opt/farzam/start-demo.sh"]
