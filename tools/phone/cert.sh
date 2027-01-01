#!/bin/sh
# A certificate for one local name, for a test on a phone. The key of the issuing authority is deleted at once,
# so the certificate that the phone trusts can never sign anything else.
# Usage: tools/phone/cert.sh <host>
set -eu
host=$1
out=.phone

# Kept while it fits the name and stays valid for a week, so the phone is set up only once.
if [ -f "$out/host.crt" ] && [ -f "$out/host.key" ] && [ -f "$out/ca.crt" ] &&
  openssl x509 -in "$out/host.crt" -noout -checkend 604800 >/dev/null &&
  openssl x509 -in "$out/host.crt" -noout -checkhost "$host" | grep -q 'does match'; then
  exit 0
fi

umask 077
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 397 \
  -subj "/CN=SPGS phone test" -keyout "$work/ca.key" -out "$out/ca.crt" \
  -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign' \
  -addext "nameConstraints=critical,permitted;DNS:$host" 2>/dev/null
openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -subj "/CN=$host" \
  -keyout "$out/host.key" -out "$work/host.csr" 2>/dev/null
printf 'subjectAltName=DNS:%s\nextendedKeyUsage=serverAuth\nbasicConstraints=critical,CA:FALSE\n' "$host" >"$work/ext"
openssl x509 -req -in "$work/host.csr" -CA "$out/ca.crt" -CAkey "$work/ca.key" -set_serial "0x$(openssl rand -hex 16)" \
  -days 397 -extfile "$work/ext" -out "$out/host.crt" 2>/dev/null
echo "New certificate: install $out/ca.crt on the phone."
