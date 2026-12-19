FROM node:22-slim AS build
WORKDIR /app
COPY package.json ./
RUN npm install --force
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --force
COPY --from=build /app/dist ./dist
EXPOSE 3000
CMD ["node", "dist/server.cjs"]