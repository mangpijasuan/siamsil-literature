FROM node:22-slim

ENV NEXT_TELEMETRY_DISABLED=1

WORKDIR /app
# Run as the unprivileged "node" user that ships with the image, not root.
RUN chown node:node /app
USER node

COPY --chown=node:node package*.json ./
RUN npm ci

COPY --chown=node:node . .
# Client and next.config rewrites are resolved at build time; bake production URLs in Coolify/compose.
ARG NEXT_PUBLIC_API_URL=http://localhost:8001
ARG SIAMSIL_API_URL=${NEXT_PUBLIC_API_URL}
ARG SIAMSIL_SITE_URL=
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV SIAMSIL_API_URL=${SIAMSIL_API_URL}
# robots.txt, the sitemap and the company page are made during the build. Without this address they tell search engines to stay
# away, so an empty or missing build value falls back to the live site. A test copy of the site must pass its own address.
ENV SIAMSIL_SITE_URL=${SIAMSIL_SITE_URL:-https://siamsil.org}
RUN npm run build

EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3002/literature').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Bind 0.0.0.0 so Coolify/Traefik can reach the process (not only 127.0.0.1).
CMD ["npm", "run", "start"]
