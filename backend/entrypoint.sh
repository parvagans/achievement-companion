#!/usr/bin/env bash
set -euo pipefail

bash /plugin/scripts/build-ra-hash.sh /backend/out
install -m 755 /plugin/bin/ac-rpcs3-iso /plugin/bin/ac-rpcs3-artwork /plugin/bin/ac-xenia /backend/out/
