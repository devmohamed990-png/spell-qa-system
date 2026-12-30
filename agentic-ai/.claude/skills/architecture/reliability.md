# Reliability Skill

## Purpose
Ensure system remains functional and stable under failures.

## Core Principles
- Design for failure
- Ensure fault tolerance
- Maintain data integrity
- Provide graceful degradation

## Techniques

### Redundancy
- Multiple instances of services
- Replicated databases

### Retry Mechanisms
- Retry failed operations
- Use exponential backoff

### Idempotency
- Ensure operations can be safely retried
- Prevent duplicate processing

### Circuit Breaker
- Stop cascading failures
- Fail fast when dependency is down

### Timeout Handling
- Avoid hanging requests
- Define proper timeout limits

### Health Checks
- Monitor service health
- Enable auto-restart

## Failure Scenarios
- Service downtime
- Network failure
- Message duplication (outbox delivery to the HR System: idempotency keys, bounded retries, FAILED state with admin retry)
- SSE connection drops (Last-Event-ID resume, heartbeats)
- Partial system failure

## Data Safety
- Avoid data loss
- Ensure consistency where required

## Output Expectations
- Failure handling strategy
- Recovery mechanisms
- High availability design