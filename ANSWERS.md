# Theoretical Answers – QDC Mini Assignment

## 1. In-Memory Data Layer to Production

Currently, `OrdersService` stores orders in a module-level `ORDERS` array. For a production system with thousands of orders and concurrent users, I would make these changes:

**Data Persistence:** Replace the in-memory array with a proper database (PostgreSQL, MongoDB, or similar). Use an ORM or query builder (TypeORM, Prisma, or Knex) to abstract database access and simplify testing.

**Service Design:** Introduce a repository layer (`OrdersRepository`) to separate data access concerns from business logic. `OrdersService` would then call the repository rather than managing the array directly. This allows:
- Easy switching between data sources (testing vs. production)
- Cleaner unit tests (mock the repository)
- Support for database transactions and migrations

**Scalability & Concurrency:**
- Use database-level locking or optimistic versioning to handle concurrent updates (e.g., `version` field on `Order`)
- Implement indexes on frequently queried fields (`id`, `customerName`, `createdAt`)
- Consider pagination for large datasets (limit/offset or cursor-based)
- Add caching (Redis) for read-heavy endpoints like `/api/orders/summary`

**Example structure:**
```
OrdersService → OrdersRepository → Database
                   ↓ (testing)
              MockOrdersRepository
```

## 2. Error Handling and API Design Tradeoffs

The current endpoint returns `Order | { error: string }`, which has these issues:
- **Type ambiguity:** Clients must check the response shape at runtime; TypeScript can't help distinguish success from failure
- **Inconsistent structure:** HTTP status codes should indicate errors; mixing success/error in the body is confusing
- **Poor contract:** No standard error schema, making it hard for clients to handle errors uniformly

**Improvements:**
1. **Use HTTP status codes properly:**
   - `200 OK` for success (with `Order` body)
   - `404 Not Found` if order doesn't exist (with error JSON)
   - `500 Internal Server Error` for server failures

2. **Adopt a consistent error response schema:**
   ```json
   { "statusCode": 404, "message": "Order with id ORD-999 not found", "error": "Not Found" }
   ```
   NestJS's `@HttpCode()` and exception filters already do this automatically.

3. **Use NestJS built-in exceptions:**
   ```typescript
   if (!order) {
     throw new NotFoundException(`Order with id ${id} not found`);
   }
   ```
   This returns `404` with a consistent error format and improves client error handling.

4. **Document in OpenAPI/Swagger** so clients know what to expect.

For a real-world POS API handling payments and inventory, clients need clear semantics so they can retry safely and avoid double-charging or overselling.

## 3. Frontend Architecture for Complex Dashboards

The current `App.tsx` directly fetches from the API and manages a single `orders` state. As the dashboard grows (filters, pagination, multiple endpoints), it will become hard to maintain. Improvements:

**1. Data Fetching Layer (Custom Hook or Service):**
   - Extract API calls into a custom hook (e.g., `useOrders()`) or service class
   - Handle loading, error, and retry logic in one place
   - Example: `useOrders({ filter, page, pageSize })` returns `{ orders, loading, error, refetch }`

**2. State Management:**
   - For complex interactions (global filters, user preferences), consider a state manager (Redux, Zustand, or Context API)
   - Keep UI state (selected tab, filter values) separate from server state (fetched orders)

**3. Component Structure:**
   - `<Dashboard />` — layout, orchestration
   - `<Filters />` — user input, state updates
   - `<OrdersList />` — dumb/presentational component
   - `<OrderDetail />` — for detail views if needed
   - Each component has a single responsibility

**4. Separation of Concerns:**
   ```
   App.tsx (routes/layout)
     ↓
   Dashboard.tsx (orchestration, state management)
     ├─ useOrders() (fetch from API, handle errors)
     ├─ useFilters() (manage filter state locally)
     ├─ Filters.tsx (UI for filtering)
     └─ OrdersList.tsx (render results)
   ```

**5. Error Boundaries & Loading States:**
   - Use React Error Boundary for failed components
   - Show spinners, skeletons, or empty states per section

This scales to 5+ API endpoints, complex filtering, and multiple views without spaghetti code.

## 4. Edge Cases and Domain Model Evolution

The current `Order` and `Garment` types are minimal. For real-world laundry operations, I see gaps:

**Missing Fields on `Garment`:**
- `quantity`: How many of this item? (e.g., 3 blue shirts)
- `price` / `serviceType`: Standard wash vs. dry clean vs. alterations (affects cost and timeline)
- `dueDate`: When is the garment promised back?
- `specialInstructions`: "No bleach", "Extra starch", etc.
- `notes`: Internal notes (e.g., "stain on collar")
- `updatedAt`: Track when status last changed

**Missing Fields on `Order`:**
- `totalPrice` / `prepaidAmount` / `balance`: Payment tracking
- `status`: Order-level status (e.g., "draft", "confirmed", "paid", "completed")
- `customerId`: Link to a customer record (for history, loyalty, etc.)
- `deliveryDate` / `pickupDate`: When will garments be ready or picked up?
- `tags` / `urgency`: Rush orders, VIP customers, etc.

**Edge Cases:**
1. **Concurrent Updates:** Two staff members mark the same garment as "ready" → last-write-wins or conflict?
2. **Partial Fulfillment:** Some garments ready, others not. Should the order status change?
3. **Cancellations:** How do you handle mid-workflow cancellations? Refund? Re-clean?
4. **Lost/Damaged Garments:** Mark as "damaged", compensate customer. Need a reason field.
5. **Prepaid Packages:** "100 items pre-paid" — track bundle usage and expiry.
6. **Status Transitions:** Can a garment go from "delivered" back to "ready"? Enforce valid transitions with a state machine or validator.

**Improved Types:**
```typescript
export type GarmentStatus = 'received' | 'in_cleaning' | 'ready' | 'delivered' | 'damaged' | 'cancelled';

export interface Garment {
  id: string;
  description: string;
  status: GarmentStatus;
  quantity: number;
  serviceType: 'standard_wash' | 'dry_clean' | 'alterations';
  price: number;
  specialInstructions?: string;
  dueDate: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  status: 'draft' | 'confirmed' | 'paid' | 'in_progress' | 'ready' | 'completed' | 'cancelled';
  garments: Garment[];
  totalPrice: number;
  paidAmount: number;
  createdAt: string;
  updatedAt: string;
  dueDate: string;
}
```

## 5. Risks of AI-Generated Code and Review Practices

AI-generated code is convenient but risky in production:

**Risks:**
1. **Logic Bugs:** AI may generate plausible-looking but incorrect algorithms (e.g., off-by-one errors in pagination, incorrect status transitions)
2. **Security Holes:** Missing input validation, SQL injection vulnerabilities, or hardcoded secrets
3. **Type Mismatches:** TypeScript compilation may pass, but runtime types could be wrong (e.g., `any` everywhere)
4. **Edge Cases Missed:** AI optimizes for the happy path; error handling and boundary conditions are often incomplete
5. **Performance Issues:** Inefficient queries or unnecessary loops (e.g., nested `filter().map()` on large arrays)
6. **API Contract Violations:** Response shapes might not match documentation or client expectations
7. **Inconsistency:** AI might use different patterns, naming conventions, or error handling styles across files

**Review Practices Before Shipping:**
1. **Code Review by Human:** Another engineer reads and tests the code, not just AI
2. **Unit Tests:** Aim for 80%+ coverage; test edge cases and error paths
3. **Integration Tests:** Verify the feature works end-to-end (API → DB, frontend → API)
4. **Security Audit:** Look for injection vectors, hardcoded secrets, missing auth checks
5. **Type Safety:** Enable strict TypeScript rules; avoid `any`
6. **Performance Testing:** Measure query times, bundle size, render times; identify N+1 queries
7. **Documentation:** Ensure AI-generated code is documented; if you can't explain it, it's risky
8. **Linting & Formatting:** Use ESLint, Prettier to catch common mistakes
9. **Manual Testing:** Smoke test in a staging environment; watch the UI for glitches

For this assignment, I treat AI-generated skeleton code as a starting point, not a finished product. The reviewer should expect well-tested, documented implementations with clear error handling.

## 6. Real-Time Updates Architecture

The current REST API doesn't support real-time updates. If the dashboard needs to reflect garment status changes as staff mark them (e.g., a garment becomes "ready"), here are approaches:

**Option A: Polling (Simple)**
- Frontend calls `GET /api/orders` every 5–10 seconds
- **Pros:** Simple to implement, no new infrastructure
- **Cons:** Wasteful (many requests with no changes), high latency (up to 10s delay), poor UX

**Option B: WebSockets (Real-Time)**
- Backend opens persistent connection; server pushes updates when garments change
- Frontend subscribes to `ORDER_UPDATED` or `GARMENT_STATUS_CHANGED` events
- **Pros:** Low latency, efficient (only sends changes)
- **Cons:** Requires connection management, more complex server (sticky sessions, load balancing)
- **Example:** Socket.IO or native WebSocket in NestJS

**Option C: Server-Sent Events (SSE) (Middle Ground)**
- Browser opens long-lived HTTP connection; server sends events as they occur
- **Pros:** Simpler than WebSockets, still low-latency
- **Cons:** Unidirectional (client can't send data back), less efficient for high throughput

**Option D: GraphQL Subscriptions**
- Similar to WebSockets but with GraphQL semantics
- **Pros:** Type-safe, consistent with a GraphQL API
- **Cons:** Requires GraphQL infrastructure change

**My Recommendation for QDC:**
- **Phase 1 (MVP):** Polling (20–30s) for simplicity
- **Phase 2:** WebSockets + message queue (Redis Pub/Sub) to broadcast garment updates to all connected clients
- **Architecture:**
  ```
  Laundry Staff App (marks garment "ready")
    ↓
  PATCH /api/garments/:id/status
    ↓
  OrdersService.updateGarmentStatus()
    ↓
  Publish to Redis: garment:ORD-1001:G-1:ready
    ↓
  WebSocket handler listens to Redis
    ↓
  Broadcast to all connected clients: { type: "GARMENT_UPDATED", data: { id: "G-1", status: "ready" } }
    ↓
  React client receives event, updates state, re-renders
  ```

**Tradeoffs:**
- **Latency vs. Cost:** Real-time (WebSockets) costs more infrastructure; polling is cheaper
- **Scalability vs. Simplicity:** WebSockets don't scale well without a message queue; polling is simpler
- **UX vs. Server Load:** Real-time feels snappy but increases server load; polling feels sluggish but is cheaper
- **For QDC:** Start with polling, switch to WebSockets once laundry staff + customers both need live visibility
