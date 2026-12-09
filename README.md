# DeskFlow – Multi-Tenant Support-Ticket SaaS Backend

DeskFlow is a multi-tenant support-ticket SaaS backend built with **Node.js 22+**, **Express 5**, **MongoDB (Mongoose)**, **Socket.IO 4.8**, **Redis 7**, and **Apache Kafka 3.9**.

---

## Quick Start (5 Commands)

```bash
cp .env.example .env
docker compose up -d
npm install
npm run seed
npm start
```

Start the two Kafka consumer services in separate terminals:

```bash
npm run consumer:notify
npm run consumer:audit
```

---

## Seeded Accounts

All seeded users use password: `Password123!`

| Tenant | Role | Emails |
| --- | --- | --- |
| **Acme** (`acme`) | Admin | `admin@acme.com` |
| **Acme** (`acme`) | Agents | `agent1@acme.com`, `agent2@acme.com` |
| **Acme** (`acme`) | Customers | `customer1@acme.com`, `customer2@acme.com` |
| **Globex** (`globex`) | Admin | `admin@globex.com` |
| **Globex** (`globex`) | Agents | `agent1@globex.com`, `agent2@globex.com` |
| **Globex** (`globex`) | Customers | `customer1@globex.com`, `customer2@globex.com` |

---

## Verification & Acceptance Checks

- **Multi-tenancy isolation test**:
  ```bash
  npm run test:tenant
  ```
- **Socket.IO test UI**: Open `http://localhost:3000/socket-test.html` in multiple tabs (e.g., Acme Customer, Acme Agent, Globex Agent).
- **DLQ demonstration**:
  ```bash
  FAIL_NOTIFY=true npm run consumer:notify
  ```
- **Redis failure resilience**:
  ```bash
  docker compose stop redis
  curl http://localhost:3000/health/ready
  curl http://localhost:3000/api/v1/tickets -H "Authorization: Bearer <TOKEN>"
  ```
- **Health endpoints**:
  - `GET /health/live`
  - `GET /health/ready`
- **Postman collection**: Import `postman/DeskFlow.postman_collection.json`.
- **Architecture diagram**: `docs/architecture.drawio`.
