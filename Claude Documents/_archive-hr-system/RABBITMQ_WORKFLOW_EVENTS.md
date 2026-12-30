# Workflow → HR System notifications over RabbitMQ (portal D-32, HR D-23)

**Date:** 2026-12-29. **Planned with:** Claude Opus 5.5. **Implemented by:** Sonnet 5.5.
**User requirement (BRD 1.1, 2026-12-29):** "When designing a workflow in the Employee Portal, the administrator should have a toggle to control whether the workflow sends notifications to the HR System through a RabbitMQ event. The administrator should be able to enable or disable HR System notifications for each workflow. When enabled, the Employee Portal should publish a RabbitMQ event to notify the HR System when the request reaches its final approval stage. The HR System should consume the event and update its records accordingly."
**User example:** an employee submits a leave request; on final approval the portal publishes an event through RabbitMQ and the HR System updates the employee's leave records.

This document is the single source of truth for both sides. Message shapes in §3 are a contract: do not rename fields.

**Amends** portal HR_INTEGRATION.md I-7/I-8: leave posting is no longer gated by `app.hr.leave.request-type-code` alone and is no longer delivered by HTTP for new requests; it is delivered by RabbitMQ when the request type's toggle is on. The leave field mapping (`app.hr.leave.field-type`, `field-period`, `types`) is unchanged.

## 1. Decisions

| Id | Decision |
|---|---|
| R-1 | **Broker.** RabbitMQ 3.13 (`rabbitmq:3.13-management`), container `erp-rabbitmq`, AMQP 5672, management UI 15672. Both services use `spring-boot-starter-amqp`. Config from env only: `RABBITMQ_HOST` (default `localhost`), `RABBITMQ_PORT` (5672), `RABBITMQ_USERNAME`, `RABBITMQ_PASSWORD`, `RABBITMQ_VHOST` (`/`). Dev defaults `guest`/`guest` are allowed in `application.yml` (guest works only from localhost); release bundles take them from `.env` with no committed real password. Switch `app.messaging.enabled` (env `APP_MESSAGING_ENABLED`, default `true`); off = nothing is published/consumed and the app starts without a broker (`spring.rabbitmq.listener.simple.auto-startup=false`, no declarables). The apps must **start even when the broker is down** (Spring AMQP connects lazily; the listener container retries). |
| R-2 | **Toggle per workflow = per request type.** Column `request_type.notify_hr boolean not null default false`. Migration sets it `true` for the type whose code equals `app.hr.leave.request-type-code` (default `LEAVE_REQUEST`) if present, so leave keeps reaching HR. Contract: `notifyHr` on `RequestTypeInput` (optional on input, default false) and on all request type outputs (`AdminRequestType`). Changing it is audited with the type update (existing audit) and emits the existing `request-types.changed` live event. It applies to requests that reach final approval after the change (it is read at approval time, not snapshotted at submit). |
| R-3 | **Designer UI.** In the request type designer (workflow step, and the Details step if that is where type-level switches live — follow D-30's `quickService` placement) a switch "Notify HR System on final approval" / "إشعار نظام الموارد البشرية عند الاعتماد النهائي" with help text "Publishes an event to the HR System through RabbitMQ when a request of this type is finally approved." When `PublicSettings.hrIntegrationEnabled` is false the switch is still editable but shows a hint "HR integration is off; no event is sent until it is enabled." Admin grid: a small "HR" badge on types with the toggle on. |
| R-4 | **Trigger.** Portal listens to `RequestEvents.Approved` (fires only when an END stage with outcome APPROVED is reached = final approval). If `hr.enabled()` **and** `app.messaging.enabled` **and** the type has `notify_hr`, write one row to the new outbox table `hr_message_outbox` **in the same transaction** (EP-ADR-006). Never call the broker inside the user's transaction. If the type is the leave type (code = `app.hr.leave.request-type-code`), also build the `leave` block exactly as today's `HrPostingService` payload, and create the `hr_posting` row (kind POST) with new column `channel = 'MQ'` (existing rows default `'HTTP'`), status PENDING, or NOT_APPLICABLE when the leave block cannot be built (then `leave` is null in the message and HR only logs the request). `HrPostingJob` (HTTP) only handles `channel = 'HTTP'` rows. When the leave type's toggle is **off**, no posting and no message (admin's choice). |
| R-5 | **Portal outbox + publisher.** Table `hr_message_outbox(id bigserial, event_id uuid unique, routing_key, request_id, payload jsonb, status PENDING/SENT/FAILED, attempts int, next_attempt_at, last_error, created_at, sent_at, result_status, result_error_code, result_at)`. `HrMessagePublisherJob` (ShedLock, every 5 s, batch 50) publishes PENDING rows due now with **publisher confirms** (`spring.rabbitmq.publisher-confirm-type=correlated`, `publisher-returns=true`, `mandatory=true`), persistent delivery mode, `messageId = event_id`, `type = <eventType>`, `contentType = application/json`, header `x-correlation-id`. Ack within 10 s → SENT; nack/return/timeout/connection error → attempts+1, backoff 5 s, 10 s, 20 s … capped at 10 min; never FAILED by attempts alone before 50 attempts (broker outages are expected to heal); FAILED rows can be retried from the admin page. Message payload never contains secrets or attachments. |
| R-6 | **Topology** (declared by **both** apps idempotently with identical arguments, so either can start first). Exchange `portal.requests` (topic, durable). Exchange `hr.results` (topic, durable). Dead-letter exchange `erp.dlx` (topic, durable). Queue `hr.portal-requests` (durable, `x-dead-letter-exchange=erp.dlx`, `x-dead-letter-routing-key=hr.portal-requests`) bound to `portal.requests` with `request.*`. Queue `portal.hr-results` (durable, DLX `erp.dlx`, DL routing key `portal.hr-results`) bound to `hr.results` with `request.*`. DLQs `hr.portal-requests.dlq` and `portal.hr-results.dlq` bound to `erp.dlx` with their routing keys. |
| R-7 | **HR consumer.** `@RabbitListener` on `hr.portal-requests`, manual ack, prefetch 10. Idempotency: table `portal_request(id, event_id uuid unique, request_reference unique per event type, …)` — a redelivered `event_id` is acked without effect (and the previous result is re-published). Processing in one DB transaction: (1) resolve employee by `requester.employeeNumber`; (2) insert `portal_request` row; (3) if `leave` present → create the leave record through the **same service method** the HTTP integration endpoint `createLeaveRecord`/integration post uses (same validation, balance check, `externalReference = request.reference`, source PORTAL); (4) commit, then publish the result (§3.3) to `hr.results`. Business failures (UNKNOWN_EMPLOYEE, UNKNOWN_LEAVE_TYPE, INSUFFICIENT_BALANCE, LEAVE_OVERLAP, INVALID_PERIOD, any 4xx-type ApiException) → row stored with status REJECTED + error code, message **acked** (no retry), result REJECTED published. Transient failures (DB/unexpected exceptions) → retried in-process 3 times (1 s, 2 s, 4 s), then rejected without requeue → DLQ. Malformed JSON / unknown `schemaVersion` → straight to DLQ. `request.cancelled` (§3.2) cancels the leave record by external reference via the existing cancel service method; unknown reference = acked, status IGNORED. |
| R-8 | **HR records.** `portal_request(id, event_id, event_type APPROVED/CANCELLED, request_reference, request_type_code, request_type_name jsonb, employee_id null, employee_number, approved_at, received_at, status PROCESSED/REJECTED/IGNORED, error_code, leave_record_id null, payload jsonb)`. Shown in HR: employee profile new tab **"Portal requests"** (reference, type, approved at, status badge, linked leave record) and the existing Integration status page gets a "Portal events" card (last received at, counts by status, broker/consumer connected yes/no). Permission: `employee.view` for the tab, existing integration-status permission for the card. Live event to HR browsers on insert (existing SSE live mechanism, prefix `/api/v1/employees/{id}`). Audit entry `PORTAL_REQUEST_RECEIVED`. |
| R-9 | **Portal result consumer.** `@RabbitListener` on `portal.hr-results`: find outbox row by `correlationEventId`, set `result_status/result_error_code/result_at`; if a `hr_posting` (MQ) exists for the reference: PROCESSED → POSTED (+ `hr_reference = leave.reference`, `available_after`), REJECTED → FAILED with the error code. Idempotent (same result twice = no change). Writes the existing `LEAVE_POSTING_CHANGED` outbound event as today. Unknown correlation id → ack + warn. |
| R-10 | **Visibility in the portal.** `RequestDetail.hrNotification` (only for holders of `request.view.all`, same rule as `hrPosting`): `{ status: PENDING|SENT|FAILED, result: PROCESSED|REJECTED|null, errorCode, sentAt, resultAt }`. Request page shows "HR System: Waiting to send / Sent / Recorded / Rejected (code)". HR integration admin page gets a "RabbitMQ" card: broker connected, outbox counts by status and by result, list of FAILED/REJECTED rows with "Retry" (FAILED → PENDING; REJECTED cannot be retried — fix in HR and the admin re-sends with "Re-send", which inserts a new outbox row with a new event_id for the same request). Endpoints under the existing `hr-integration` tag and `settings.manage` permission: `GET /api/v1/admin/hr-integration/messages?status=&result=&page=&size=`, `POST /api/v1/admin/hr-integration/messages/{id}/retry`, `POST /api/v1/admin/hr-integration/messages/{id}/resend`; `HrIntegrationStatus.messaging {enabled, connected, counts}`. |
| R-11 | **Cancellation.** If an approved request that was notified (outbox row SENT or PENDING) is later cancelled (code path exists, I-7 note), write a `request.cancelled` outbox row; a PENDING approved row not yet sent is marked FAILED-cancelled instead (status `CANCELLED`) and nothing is sent. |
| R-12 | **Tests.** Unit tests both sides with `RabbitTemplate` / channel mocked: outbox row on approval only when toggle+enabled; leave block mapping; no row when toggle off; publisher confirm ack/nack/return handling and backoff; HR consumer idempotency, leave created, each business error → REJECTED + ack, transient → DLQ path, malformed → DLQ; portal result consumer updates outbox and posting. Contract/JSON shape tests: serialize the Java records and assert the exact field names of §3. No Testcontainers. A live end-to-end run against the dev `erp-rabbitmq` container is done by the main session. |

## 2. Configuration (both apps, `application.yml`)
```yaml
spring:
  rabbitmq:
    host: ${RABBITMQ_HOST:localhost}
    port: ${RABBITMQ_PORT:5672}
    username: ${RABBITMQ_USERNAME:guest}
    password: ${RABBITMQ_PASSWORD:guest}
    virtual-host: ${RABBITMQ_VHOST:/}
    publisher-confirm-type: correlated   # portal and HR (HR publishes results)
    publisher-returns: true
    listener:
      simple:
        acknowledge-mode: manual
        prefetch: 10
        auto-startup: ${APP_MESSAGING_ENABLED:true}
app:
  messaging:
    enabled: ${APP_MESSAGING_ENABLED:true}
```
Actuator: the RabbitMQ health indicator must **not** make `/actuator/health` DOWN (`management.health.rabbit.enabled: false`); broker state is shown on the integration pages instead.

## 3. Messages (JSON, UTF-8, camelCase, dates ISO-8601, `schemaVersion: 1`)

### 3.1 `request.approved` (portal → exchange `portal.requests`)
```json
{
  "schemaVersion": 1,
  "eventId": "6f1c…uuid",
  "eventType": "REQUEST_APPROVED",
  "occurredAt": "2026-12-29T10:15:00Z",
  "request": {
    "reference": "REQ-2026-000123",
    "typeCode": "LEAVE_REQUEST",
    "typeName": { "ar": "طلب إجازة", "en": "Leave request" },
    "submittedAt": "2026-12-27T08:00:00Z",
    "approvedAt": "2026-12-29T10:15:00Z",
    "finalApprover": { "employeeNumber": "E0042", "name": "…" }
  },
  "requester": { "employeeNumber": "E0007", "username": "sara" },
  "leave": {
    "leaveTypeCode": "ANNUAL",
    "startDate": "2027-01-05",
    "endDate": "2027-01-07",
    "note": "Family trip"
  },
  "fields": { "reason": "Family trip", "period": { "start": "2027-01-05", "end": "2027-01-07" } }
}
```
`leave` is null for non-leave types and for unmappable leave requests. `fields` = submitted form data without attachment values (attachment fields are omitted), so HR can keep a copy of what was approved.

### 3.2 `request.cancelled` (portal → `portal.requests`)
```json
{ "schemaVersion": 1, "eventId": "…", "eventType": "REQUEST_CANCELLED", "occurredAt": "…",
  "request": { "reference": "REQ-2026-000123", "typeCode": "LEAVE_REQUEST" },
  "requester": { "employeeNumber": "E0007" }, "reason": "Cancelled in the Employee Portal" }
```

### 3.3 `request.processed` (HR → exchange `hr.results`, routing key `request.processed`)
```json
{ "schemaVersion": 1, "eventId": "…new uuid…", "eventType": "REQUEST_PROCESSED", "occurredAt": "…",
  "correlationEventId": "6f1c…uuid (eventId of 3.1/3.2)",
  "requestReference": "REQ-2026-000123",
  "status": "PROCESSED",            // PROCESSED | REJECTED | IGNORED
  "errorCode": null,                // e.g. INSUFFICIENT_BALANCE, LEAVE_OVERLAP, UNKNOWN_EMPLOYEE
  "leave": { "reference": "LV-2027-0004", "days": 3, "availableAfter": 18.0 }   // null when no leave record
}
```
AMQP properties on every message: `messageId = eventId`, `type = eventType`, `contentType = application/json`, `deliveryMode = PERSISTENT`, header `x-correlation-id` (HTTP correlation id of the approving request when available).

## 4. Infrastructure
- Dev: `erp-rabbitmq` container (`rabbitmq:3.13-management`, ports 5672/15672, named volume `erp-rabbitmq-data`), added to the dev compose next to the databases (runbook: `docker start … erp-rabbitmq`).
- Release `release/Projects/docker-compose.yml` and `release/Client/Hamada/docker-compose.yml`: service `rabbitmq` (same image, healthcheck `rabbitmq-diagnostics -q ping`, volume, `RABBITMQ_DEFAULT_USER/PASS` from `.env`), portal-api and hr-api get `RABBITMQ_HOST=rabbitmq` + credentials and `depends_on` rabbitmq (condition healthy is optional; apps tolerate a missing broker). README/.env.example updated; management port not published by default in client bundles.

## 5. Out of scope
Migrating account-status / SSE events to RabbitMQ; RabbitMQ for the ERP (Inventory) system; notifying HR for REJECTED or COMPLETED outcomes (only final APPROVED, plus cancellation of a notified request).

## 6. Implementation notes (HR)
Implemented 2026-12-29 by Sonnet 5.5 (HR D-23). Code: `hr-system-ms/src/main/java/com/hrsystem/integration/messaging/`, migration `007-portal-requests.sql`, frontend `PortalRequestsTab.tsx` and `IntegrationStatusCard.tsx`.

Deviations and choices:
1. **Starter.** Spring Boot 4.2 `spring-boot-starter-amqp` is the AMQP 1.0 client and brings no `spring-rabbit`; HR uses `spring-boot-starter-rabbitmq` (RabbitMQ 0.9.1, `spring.rabbitmq.*`). The portal needs the same starter.
2. **Consumer without a message converter.** The listener takes the raw `Message`, parses the JSON itself (Jackson records in `PortalMessages`, unknown fields ignored) and acks or rejects with the channel (`basicAck` / `basicReject(requeue=false)`). Missing `eventId` (not a UUID), `request.reference` (max 50 chars, it becomes the leave external reference) or `requester.employeeNumber` is treated as malformed (DLQ).
3. **Transactional outbox for the result.** `result_payload` (text, exact bytes), `result_state`, `result_attempts`, `result_next_attempt_at`, `result_last_error`, `result_sent_at` live on the `portal_request` row and are written in the processing transaction; no separate table. Publish happens right after commit; `ResultPublishJob` (ShedLock `portalResultPublisher`, every 5 s, batch 50) retries PENDING rows with backoff 5 s doubling to 5 min. There is no FAILED state: the broker is expected to heal.
4. **Redelivered `eventId`** is acked with no effect and its stored result is published again (forced, even if already SENT).
5. **Same request, new `eventId`** (for example an administrator re-sends it): `portal_request` has a partial unique index on `(event_type, request_reference) where status = 'PROCESSED'`. A second event for a request already PROCESSED is stored as `IGNORED` with `error_code = ALREADY_PROCESSED`, creates no second leave, and is answered with status `PROCESSED` and the earlier leave block, so the portal shows it as recorded. A re-send after a REJECTED request is processed normally.
6. **Error codes.** `UNKNOWN_EMPLOYEE` (approved and employee number unknown), `UNKNOWN_LEAVE_TYPE` (leave type code not found or blank), `INVALID_PERIOD` (HR `INVALID_DATES`, `LEAVE_YEAR_SPAN`, `ZERO_DAYS`, or an unparsable ISO date), all other 4xx codes unchanged (`INSUFFICIENT_BALANCE`, `LEAVE_OVERLAP`, `EMPLOYEE_TERMINATED`, `INACTIVE_REFERENCE`, `INVALID_STATE`). 5xx and non-API exceptions are transient.
7. **Cancellation.** `request.cancelled` finds the PORTAL leave by external reference (`LeaveService.findPortalRecord`); none = row `IGNORED`, result `IGNORED`; found = `IntegrationService.cancelPortalLeave` (the method of the HTTP cancel), row `PROCESSED`, result carries the leave block with the balance after cancelling.
8. **Shared leave code path.** `IntegrationService.recordPortalLeave` and `cancelPortalLeave` are used by both the HTTP integration endpoints and the consumer (same validation, balance and overlap checks, audit and `LEAVE_RECORD_CHANGED` event for the portal). The consumer does not use the HTTP idempotency table; `portal_request.event_id` is its idempotency key. Actor in the audit log is `system`.
9. **Status card.** `IntegrationStatus.portalEvents {enabled, connected, lastReceivedAt, processed, rejected, ignored, pendingResults}`; `connected` means the HR listener container has an active consumer (`SimpleMessageListenerContainer.getActiveConsumerCount() > 0`), which is false while the broker is down or messaging is off. `pendingResults` counts results not yet confirmed.
10. **Tab data.** `GET /api/v1/employees/{employeeId}/portal-requests?page&size` (tag `portalRequests`, `employee.view`) returns reference, type, event type, approved/received times, status, error code, linked leave record id + reference and `resultSent`; the raw message and `fields` are stored in `portal_request.payload` but never returned (HR-10: they can hold personal data).
11. **Live event** `portal-request.changed {employeeId}` (employeeId omitted for an unknown employee) refreshes `/api/v1/employees` and `/api/v1/integration-status` queries.
12. **Config.** As section 2, plus `spring.rabbitmq.connection-timeout: 5s` and `spring.rabbitmq.template.mandatory: true`. With the broker down the app starts and `/actuator/health` stays UP; the listener container logs a connection error every 5 s until the broker returns.

