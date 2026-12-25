#!/bin/sh
# Serversiz demo sahifani ../demo papkasiga yig'adi
cd "$(dirname "$0")/.." && rm -rf demo && mkdir demo && cp demo-src/index.html demo/ && cp public/index.html demo/app.html && cp public/admin.html public/common.js public/seed.js public/display.woff public/text.woff public/logo.png core.js demo/ && cp -r public/menu demo/
