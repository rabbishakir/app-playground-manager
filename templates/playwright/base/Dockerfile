FROM mcr.microsoft.com/playwright:v1.49.1-noble
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 9323
# Run the tests, then keep serving the HTML report (restart the project to re-run).
CMD ["sh", "-c", "npx playwright test; npx playwright show-report --host 0.0.0.0 --port 9323"]
