#!/bin/sh
NODE_PATH=tools/node_modules tools/node_modules/.bin/esbuild app/src/main.js --bundle --format=esm --minify --target=es2020 --outfile=app/app.js --log-level=warning
