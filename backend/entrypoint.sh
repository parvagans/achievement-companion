#!/usr/bin/env bash
set -euo pipefail

bash /plugin/scripts/build-ra-hash.sh /backend/out
install -m 755 /plugin/bin/ac-rpcs3-iso /plugin/bin/ac-rpcs3-artwork /plugin/bin/ac-xenia /backend/out/
install -m 644 /plugin/bin/ac-xenia-containers.py /plugin/bin/ac-xenia-gpd.py /plugin/bin/ac-xenia-media.py /backend/out/
