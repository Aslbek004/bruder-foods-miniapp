FROM node:22-alpine
WORKDIR /app
COPY package.json server.js core.js ./
COPY public ./public
RUN mkdir data && chown node:node data
USER node
CMD ["node", "server.js"]
