# System Architecture

## 1. Layered Architecture

```mermaid
flowchart TD
  Client[Browser / HTTP Client] --> Routes[HTTP Layer: Routes & App]
  Routes --> Services[Service Layer: Use Cases]
  Services --> Domain[Domain Layer: Rules & State Machine]
  Services --> Repos[Repository Layer: Data Access]
  Repos --> DB[(SQLite / In-Memory Store)]