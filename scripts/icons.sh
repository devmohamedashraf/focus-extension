#!/usr/bin/env bash
# Renders the logo to PNGs with headless Chrome. Run it after changing the logo:
#   bash scripts/icons.sh
# assets/icon.svg (the owl's head on its blue tile) → icons/16, 32, 48 and
#   128.png, and icons/mark.png: the mark next to "Focus" in each page,
#   rendered without its blue tile so the page can paint the tile in the
#   accent colour picked in Settings (img.mark in theme.css)
set -euo pipefail
cd "$(dirname "$0")/.."
chrome=${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# render <svg> <size>:<name> ...
render() {
  local svg; svg=$(base64 -w0 "$1"); shift
  local jobs; jobs=$(printf "'%s'," "$@")
  cat > "$tmp/render.html" <<HTML
<body><script>
const img = new Image();
img.onload = () => {
  document.body.textContent = [$jobs].map((job) => {
    const [size, name] = job.split(':');
    const c = document.createElement('canvas');
    c.width = c.height = +size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, +size, +size);
    return name + ' ' + c.toDataURL('image/png').split(',')[1];
  }).join('\n');
};
img.src = 'data:image/svg+xml;base64,$svg';
</script></body>
HTML
  "$chrome" --headless=new --disable-gpu --virtual-time-budget=2000 --dump-dom "file://$tmp/render.html" 2>/dev/null \
    | sed -n 's/<[^>]*>//g; /^[a-z0-9]\+ /p' \
    | while read -r name data; do echo "$data" | base64 -d > "icons/$name.png"; echo "Wrote icons/$name.png"; done
}

render assets/icon.svg 16:16 32:32 48:48 128:128
sed 's/fill="#2f4bd0"/fill="none"/' assets/icon.svg > "$tmp/mark.svg"
render "$tmp/mark.svg" 48:mark
