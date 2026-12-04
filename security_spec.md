# COMER Firestore Security Specification

## 1. Data Invariants
1. A user document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. PII (`email`) is omitted from Firestore client documents or isolated strictly to owner-only reads (no `allow list` on `/users`).
3. A `savedBasket` at `/users/{userId}/savedBaskets/{basketId}` requires the parent `/users/{userId}` document to exist (`Master Gate`), must enforce `userId == request.auth.uid`, and must bound `skus.size() <= 25`.
4. An `activeOrder` at `/users/{userId}/activeOrders/{orderId}` requires parent `/users/{userId}` to exist on create, must enforce `orderCode == orderId`, `userId == request.auth.uid`, bounded `items` (`1..25`), monotonic transit progression (`liveStep` and `progress` cannot regress), and locks once `status == 'delivered'`.
5. An `orderHistory` record at `/users/{userId}/orderHistory/{orderId}` requires parent `/users/{userId}` to exist on create, cannot be deleted, cannot mutate financial totals, ordered `items`, or store metadata, and locks permanently once `status == 'delivered'`.
6. An `orderFeedback` record at `/users/{userId}/orderFeedback/{orderId}` requires the parent `orderHistory/{orderId}` document to exist with `status == 'delivered'`, validates `rating` (`1..5`), `sentiment` (`positive|neutral|negative`), and `comment` (`<= 500`), cannot be deleted, and preserves `orderCode`, `userId`, `storeId`, `storeName`, and `createdAt`.
7. All timestamps (`createdAt`, `updatedAt`) must match `request.time`.
8. No user can inflate `rewardsPoints` arbitrarily above single-order increments or modify `uid` / `createdAt` after creation.
9. Public storefront collections (`/stores/{storeId}` and `/menuItems/{itemId}`) are readable only when `currency == 'KES'` and writable solely by a verified catalog admin (`email_verified == true && email == 'captainopi09@gmail.com'`), with every `menuItems` document referencing an existing parent `/stores/{storeSlug}`.

## 2. Adversarial Test Cases ("Dirty Dozen" Payloads)
1. **Unauthenticated read on `/users/uid1/activeOrders/COMER-10001`**: Must return `PERMISSION_DENIED`.
2. **Cross-user read on `/users/uid2/activeOrders/COMER-10001` as `uid1`**: Must return `PERMISSION_DENIED`.
3. **Unverified email write (`email_verified: false`) on `activeOrders`, `orderHistory`, `stores`, or `menuItems`**: Must return `PERMISSION_DENIED`.
4. **UID spoofing (`{ userId: "uid2" }` under `/users/uid1/activeOrders/COMER-10001`)**: Must return `PERMISSION_DENIED`.
5. **Shadow field injection (`{ ..., adminOverride: true }`)**: Must return `PERMISSION_DENIED` via `hasOnly`.
6. **Negative or astronomical `totalKes` / `progress` / `priceKes` (`progress: 500`, `priceKes: -50`)**: Must return `PERMISSION_DENIED`.
7. **Collection scraping (`list /users/uid1/activeOrders` without matching `userId`)**: Must return `PERMISSION_DENIED`.
8. **Oversized or mismatched ID (`150` chars, `orderCode != orderId`, `slug != storeId`, or `itemId != docId`)**: Must return `PERMISSION_DENIED`.
9. **Client-forged timestamp (`createdAt: "2020-01-01"`)**: Must return `PERMISSION_DENIED` via `request.time`.
10. **Terminal state unlock attempt (updating an `orderHistory` doc after `status == 'delivered'`)**: Must return `PERMISSION_DENIED`.
11. **Non-admin catalog write or orphaned `menuItems` doc referencing a nonexistent `storeSlug`**: Must return `PERMISSION_DENIED`.
12. **Unbounded `items`, `branches`, or `menuCategories` array (`size > limit`) or non-KES `currency` (`"USD"`)**: Must return `PERMISSION_DENIED`.

