# A container image of the same app, for the day it should run somewhere other than Vercel (for example Google Cloud Run).
# Nothing in the app needs it today: Vercel builds from the repository and ignores this file.
#
#   docker build -t aurix \
#     --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=... \
#     --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=... --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=... .
#   docker run -p 8080:8080 --env-file .env.local aurix
#
# NEXT_PUBLIC_* values are written into the page code while it is built, so they are build arguments. Every other value
# (the Firebase Admin key, the AI key, the lead emails) is read when the server starts, so it goes in --env-file or the host's settings.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_CONTACT_EMAIL
ARG NEXT_PUBLIC_EVENT_TZ
ARG NEXT_PUBLIC_ANDROID_APK_URL
ARG NEXT_PUBLIC_IPHONE_APP_URL
ENV AURIX_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8080
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 8080
CMD ["node", "server.js"]
