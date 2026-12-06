FROM node:22-alpine
RUN apk add --no-cache docker-cli docker-cli-compose git
WORKDIR /opt/manager
COPY package.json ./
COPY lib ./lib
COPY public ./public
COPY templates ./templates
COPY server.mjs ./
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.mjs"]
