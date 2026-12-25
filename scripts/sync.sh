#!/bin/sh
# Sync the fast working copy (/tmp/student-saas) to the persistent volume (/workspace/student-saas).
set -e
SRC=${SRC:-/tmp/student-saas}
DST=${DST:-/workspace/student-saas}
mkdir -p "$DST"
tar --exclude=node_modules --exclude=.pgdata --exclude=dist --exclude=coverage -cf - -C "$SRC" . | tar -xf - -C "$DST"
echo "synced $SRC -> $DST"
