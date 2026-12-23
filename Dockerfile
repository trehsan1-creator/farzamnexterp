FROM frappe/erpnext:v15.129.3@sha256:eb366a6ad9770aebf7bee7508077aafa3477f69358207aa7625afaf68bc08a45

USER root
COPY --chmod=755 deployment/start.sh /opt/farzam/start.sh
COPY deployment/configure.py /opt/farzam/configure.py
ENV FARZAM_ERP_VERSION=15.129.3
ENTRYPOINT ["/opt/farzam/start.sh"]
CMD ["serve"]
