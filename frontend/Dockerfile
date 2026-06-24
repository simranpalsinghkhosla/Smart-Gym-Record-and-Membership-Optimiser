FROM node:18-alpine

WORKDIR /app

COPY package.json .

# Install dependencies (ignoring peer dependency conflicts for Next 15 / React 19 RC)
RUN npm install --legacy-peer-deps

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
