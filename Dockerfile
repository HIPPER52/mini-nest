FROM node:22-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY test ./test
RUN npm run build


FROM builder AS dev
ENV NODE_ENV=development
RUN chown -R node:node /app
USER node
CMD ["npm", "test"]
