FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run db:generate && npm run build && mkdir -p .football-iq && chown node:node .football-iq
USER node
ENV HOST=0.0.0.0 NODE_ENV=production
EXPOSE 4000
CMD ["sh","-c","npm run db:migrate && npm start"]
