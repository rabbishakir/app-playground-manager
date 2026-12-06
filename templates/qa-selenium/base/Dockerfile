FROM maven:3.9-eclipse-temurin-21
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline || true
COPY src ./src
# Wait for the Selenium grid, run the tests, publish the TestNG HTML report to the shared volume.
CMD ["sh", "-c", "until curl -sf http://selenium:4444/status | grep -q '\"ready\": *true'; do sleep 2; done; mvn -B test; rm -rf /reports/*; cp -r target/surefire-reports/. /reports/; echo 'Report published.'"]
