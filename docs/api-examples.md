# API Examples (Build 4)

Start the server first with `npm start` (runs on `http://localhost:3000`).

## 1. Health Check
```bash
curl http://localhost:3000/health

curl -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -H "x-user-id: org-1" \
  -d '{"title":"Abuja Jazz Night","city":"Abuja","venue":"Transcorp Hilton","startsAt":"2026-12-05T17:00:00Z"}'

  curl -X POST http://localhost:3000/api/events/<EVENT_ID>/tiers \
  -H "Content-Type: application/json" \
  -H "x-user-id: org-1" \
  -d '{"name":"General","priceCents":500000,"capacity":100}'

  curl -X POST http://localhost:3000/api/events/<EVENT_ID>/publish \
  -H "x-user-id: org-1"

  curl "http://localhost:3000/api/events?q=jazz&city=abuja&maxPriceCents=500000&sortBy=price"

  curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "x-user-id: user-1" \
  -d '{"tierId":"<TIER_ID>","quantity":2}'

  curl -X POST http://localhost:3000/api/bookings/<REFERENCE>/pay \
  -H "Content-Type: application/json" \
  -H "x-user-id: user-1" \
  -d '{}'

  curl -X POST http://localhost:3000/api/bookings/<REFERENCE>/cancel \
  -H "x-user-id: user-1"

  