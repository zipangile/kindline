FROM node:24-alpine
WORKDIR /app
COPY server.js ./
COPY public-site ./public-site
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server.js"]
