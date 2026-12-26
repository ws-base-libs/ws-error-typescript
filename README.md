# `ws-error-typescript`

Domain-free, zero-dependency TypeScript error value and `Result` primitives for strict ESM codebases (`exactOptionalPropertyTypes: true`).

## Exports

- `WsError<Code extends string = string>` — structured error value with `code`, optional non-empty `message`, and optional non-empty `source`.
- `Result<T, E extends WsError = WsError>` — discriminated union of `{ readonly ok: true; readonly value: T }` and `{ readonly ok: false; readonly error: E }`.
- `ok(value)` / `ok()` — construct success results (including `Result<void, never>`).
- `err(error)` — construct failure results.
- `isOk(result)` / `isErr(result)` — type-narrowing predicates for `Result`.
- `makeError(code, message?, source?)` / `makeError(code, { message?, source? })` — construct a `WsError` while omitting empty (`""`) or `undefined` optional fields.
- `mapResult(result, fn)` — transform a success value while preserving errors unchanged.
- `andThen(result, fn)` — chain fallible computations and compose their error unions.
- `createErrorDisplayMap({ entries, fallback })` — build a prototype-safe error display lookup with a mandatory `fallback` arm for unknown error codes.

## Scripts

```bash
pnpm install --frozen-lockfile
pnpm run lint
pnpm run typecheck
pnpm run build
pnpm test
```

## Licence

MIT, see [LICENSE](LICENSE).
