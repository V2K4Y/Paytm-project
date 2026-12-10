FROM node:20-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json turbo.json tsconfig.json ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts

# Placeholders so `next build` and `prisma generate` can run without a live database.
ENV DATABASE_URL=postgresql://paytm:paytm@localhost:5432/paytm?schema=public
ENV DIRECT_DATABASE_URL=postgresql://paytm:paytm@localhost:5432/paytm?schema=public
ENV NEXTAUTH_SECRET=build-time-placeholder
ENV NEXTAUTH_URL=http://localhost:3001

RUN npm ci
RUN npm run build

ENV NODE_ENV=production

EXPOSE 3001

CMD ["npm", "run", "start", "--workspace=user-app", "--", "-H", "0.0.0.0", "-p", "3001"]
