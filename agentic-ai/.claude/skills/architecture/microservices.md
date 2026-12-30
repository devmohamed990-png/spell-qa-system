# Microservices Architecture Skill

## Purpose
Design and implement loosely coupled, scalable services. Employee Portal starts as a modular monolith (`employee-portal-ms`, EP-ADR-002): apply these rules to module boundaries now, so a module can become a service later.

## Principles
- Each service has a single responsibility (one product = one service)
- Services are independently deployable (own image, deployment, version and release cycle)
- Data ownership is per service (database-per-service)

## Service Design
- Define clear boundaries
- Avoid shared databases
- Each service owns its API contract; the contract lives in the service repo (`src/main/resources/static/open-api-contracts/employee-portal-ms.yml`) and is versioned
- Communicate via APIs or events
- Independent deploys need backward-compatible changes (additive API changes, versioned event types)

## Communication
- Synchronous → REST APIs (HTTP/JSON, versioned contracts)
- Asynchronous → Events (in-process domain events + transactional outbox now; a broker only if a module is extracted)
- Server to frontend → SSE
- No message broker in the MVP (EP-ADR-002)

## Data Ownership
- Each service owns its data (own database/schema; no shared tables)
- No direct DB access across services; other services use the API or events

## Resilience
- Handle failures gracefully
- Use retries and fallbacks

## Anti-Patterns
- Distributed monolith
- Tight coupling between services
- Shared database across services

## Output Expectations
- Clear service boundaries
- Scalable and maintainable design