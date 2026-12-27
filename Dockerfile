# Game Night, hosted mode: one Node process serves the pages and the live room.
# It will not start without HOST_PASSWORD (12 characters or more), set on the host, never here.
FROM node:20-slim

WORKDIR /srv/app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
RUN npm run build

# The show, its backups and the uploaded media live in /data. Mount a disk there to keep them.
ENV HOSTED=1 \
    SHOW_CONFIG_DATA_DIR=/data \
    PORT=8080
RUN mkdir -p /data
EXPOSE 8080
CMD ["npx", "tsx", "server/index.ts"]
