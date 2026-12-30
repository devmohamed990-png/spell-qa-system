# Event-Driven Architecture Skill

## Purpose
Enable asynchronous communication using events.

## Core Concepts
- Producer → emits events
- Consumer → processes events
- Broker → not used in the MVP (modular monolith); in-process Spring application events + transactional outbox to the HR System. Add a broker only when a module is extracted (needs an ADR)
- Push → delivers server-to-browser events (SSE)

## Event Design
- Use meaningful event names (e.g., test.created)
- Include necessary data only
- Ensure immutability

## Flow
1. Event produced
2. Listeners handle the event after commit (`@TransactionalEventListener`); external delivery goes through the outbox worker
3. Consumers process independently

## Benefits
- Loose coupling
- Scalability
- Asynchronous processing

## Challenges
- Event ordering
- Duplicate events
- Failure handling

## Best Practices
- Idempotent consumers
- Retry mechanisms
- Dead-letter queues
- Transactional outbox and publisher confirms
- Topic exchanges, durable queues; consumers keyed by eventId
- No message broker in the MVP (EP-ADR-002)

## Output Expectations
- Clear event definitions
- Reliable event flow