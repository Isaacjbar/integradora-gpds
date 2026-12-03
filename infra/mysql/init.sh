#!/bin/bash
# Runs once, when the MySQL data dir is empty. Creates one database + one user per project/environment.
set -e
for p in p1 p2 p3; do
  for e in test prod; do
    db="${p}_${e}"
    user="u_${p}_${e}"
    var="MYSQL_PW_$(echo "${p}_${e}" | tr '[:lower:]' '[:upper:]')"
    pw="${!var}"
    mysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS \`${db}\` CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS '${user}'@'%' IDENTIFIED BY '${pw}';
GRANT ALL PRIVILEGES ON \`${db}\`.* TO '${user}'@'%';
FLUSH PRIVILEGES;
SQL
  done
done
