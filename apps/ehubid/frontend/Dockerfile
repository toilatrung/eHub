FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL=http://localhost:3000
ARG VITE_APP_BASE_URL=http://localhost
ARG VITE_OIDC_AUTHORIZE_URL=http://localhost:3000/authorize

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_APP_BASE_URL=$VITE_APP_BASE_URL
ENV VITE_OIDC_AUTHORIZE_URL=$VITE_OIDC_AUTHORIZE_URL

RUN npm run build

# ---

FROM nginx:1.27-alpine AS production

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
