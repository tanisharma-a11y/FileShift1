# ─── Serve FileShift with Nginx on Render ────────────────────────────────────
# Render injects a $PORT env var at runtime — we use envsubst to apply it.
FROM nginx:1.27-alpine

# Install gettext for envsubst
RUN apk add --no-cache gettext

# Remove the default Nginx welcome page
RUN rm -rf /usr/share/nginx/html/*

# Copy all static assets
COPY index.html     /usr/share/nginx/html/
COPY style.css      /usr/share/nginx/html/
COPY app.js         /usr/share/nginx/html/
COPY sw.js          /usr/share/nginx/html/
COPY manifest.json  /usr/share/nginx/html/
COPY icons/         /usr/share/nginx/html/icons/

# Store the nginx template (uses $PORT placeholder)
COPY nginx.conf /etc/nginx/nginx.conf.template

# Render sets $PORT at container start — substitute it, then launch nginx
CMD ["/bin/sh", "-c", "envsubst '${PORT}' < /etc/nginx/nginx.conf.template > /etc/nginx/conf.d/default.conf && nginx -g 'daemon off;'"]
