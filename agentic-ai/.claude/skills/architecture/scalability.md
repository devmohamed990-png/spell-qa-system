# Scalability Skill

## Purpose
Design systems that can handle increasing load efficiently without performance degradation.

## Types of Scalability
- Vertical Scaling → Increase resources (CPU, RAM)
- Horizontal Scaling → Add more instances (preferred)

## Core Principles
- Design stateless services
- Enable horizontal scaling
- Distribute load effectively
- Avoid bottlenecks

## Techniques

### Load Balancing
- Distribute traffic across instances
- Use reverse proxies or cloud load balancers

### Caching
- Reduce repeated computation
- Use Redis / in-memory caching
- Cache frequently accessed data

### Database Scaling
- Read replicas for scaling reads
- Sharding for large datasets
- Index optimization

### Asynchronous Processing
- Use scheduled workers (ShedLock) for heavy or delayed tasks (outbox, SLA escalation); in-app notifications by polling first, SSE later if needed
- Decouple services

### Partitioning
- Split data by key (e.g., testId, userId)
- Ensure even distribution

## Bottlenecks to Watch
- Database contention
- Synchronous dependencies
- Large payloads
- Blocking operations

## Trade-offs
- Complexity vs performance
- Consistency vs scalability

## Output Expectations
- Scalable architecture design
- Identified bottlenecks
- Scaling strategy (horizontal preferred)