set -e
# Builds dist-formcoach/index.html: the Form coach page as one self-contained file.
npx esbuild src/formcoach/main.js --bundle --minify --format=iife --outfile=/tmp/fc-app.js --log-level=warning
mkdir -p dist-formcoach
python3 - <<'PY'
js=open('/tmp/fc-app.js').read().replace('</script','<\\/script')
h=open('src/formcoach/shell.html').read().replace('/*APP*/',js)
open('dist-formcoach/index.html','w').write(h); print('formcoach', len(h))
PY
