# Postgres 17 with pgBackRest, for Dokkr's backup and restore integration tests.
FROM postgres:17-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends pgbackrest openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && rm -f /etc/pgbackrest.conf \
 && mkdir -p /etc/postgresql-tls /etc/pgbackrest /etc/dokkr /var/log/pgbackrest /var/spool/pgbackrest /var/lib/pgbackrest \
 && openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -days 3650 \
      -subj "/CN=dokkr-test" -keyout /etc/postgresql-tls/server.key -out /etc/postgresql-tls/server.crt \
 && chown -R postgres:postgres /etc/postgresql-tls /etc/pgbackrest /etc/dokkr /var/log/pgbackrest /var/spool/pgbackrest /var/lib/pgbackrest \
 && chmod 0600 /etc/postgresql-tls/server.key
# Loads the postgresql.conf lines that Dokkr's renderer produced, which the test copies to /etc/dokkr/dokkr.conf.
COPY dokkr-include.sh /docker-entrypoint-initdb.d/dokkr-include.sh
