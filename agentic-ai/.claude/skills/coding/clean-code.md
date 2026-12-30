# Clean Code Skill

## Purpose
Ensure all code is readable, maintainable, and production-ready.

## Principles
- Use meaningful and descriptive names
- Keep functions small and focused
- Follow Single Responsibility Principle (SRP)
- Prefer readability over cleverness

## Naming Conventions
- Classes → Nouns (e.g., AppointmentService)
- Methods → Verbs (e.g., createAppointment)
- Variables → Clear and intention-revealing

## Function Design
- Max ~30 lines per function as possible and in case not possible you can decide.
- One responsibility per function
- Use early returns to reduce nesting

## Structure
- Controller → handles HTTP
- Service → contains business logic
- Repository → handles persistence

## Best Practices
- Avoid duplication (DRY)
- Use constants instead of magic numbers
- Write self-documenting code
- Keep consistent formatting

## Anti-Patterns to Avoid
- God classes
- Deep nesting (>3 levels)
- Long parameter lists
- Unclear naming

## Output Expectations
- Clean, readable, modular code
- Clear separation of concerns