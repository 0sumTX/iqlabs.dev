# Builder stage
FROM node:20-alpine AS build
WORKDIR /app

# Install build tooling and system headers for native addons (usb)
RUN apk add --no-cache python3 build-base libusb-dev eudev-dev linux-headers pkgconfig \
  && ln -sf python3 /usr/bin/python
ENV PYTHON=python3

COPY package*.json ./
RUN npm install --legacy-peer-deps

COPY . .

# Use production environment variables for build
RUN cp .env.production .env

ENV NODE_ENV=production
RUN npm run build

# Runtime stage
FROM caddy:2.8-alpine

# Copy Caddy config and built assets
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

EXPOSE 80
