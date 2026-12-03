import { describe, expect, it, vi } from "vitest";
import {
  andThen,
  createErrorDisplayMap,
  type ErrorDisplayEntry,
  err,
  isErr,
  isOk,
  makeError,
  mapResult,
  ok,
  type Result,
  type WsError,
} from "../src/index.js";

describe("ok and err constructors", () => {
  it("constructs ok results with values including falsy primitives", () => {
    const num = ok(42);
    expect(num).toEqual({ ok: true, value: 42 });

    const zero = ok(0);
    expect(zero).toEqual({ ok: true, value: 0 });

    const empty = ok("");
    expect(empty).toEqual({ ok: true, value: "" });

    const flag = ok(false);
    expect(flag).toEqual({ ok: true, value: false });

    const nil = ok(null);
    expect(nil).toEqual({ ok: true, value: null });

    const payload = { id: "abc", count: 3 };
    const obj = ok(payload);
    expect(obj.ok).toBe(true);
    if (obj.ok) {
      expect(obj.value).toBe(payload);
    }
  });

  it("constructs void ok() results", () => {
    const voidResult: Result<void, WsError<"IO_ERROR">> = ok();
    expect(voidResult.ok).toBe(true);
    expect(voidResult).toEqual({ ok: true, value: undefined });
  });

  it("constructs err results preserving the error object", () => {
    const error: WsError<"NOT_FOUND"> = {
      code: "NOT_FOUND",
      message: "Record does not exist",
      source: "Store.get",
    };
    const result: Result<number, WsError<"NOT_FOUND">> = err(error);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(error);
      expect(result.error.code).toBe("NOT_FOUND");
      expect(result.error.message).toBe("Record does not exist");
      expect(result.error.source).toBe("Store.get");
    }
  });
});

describe("makeError", () => {
  it("omits message and source when not provided", () => {
    const error = makeError("INVALID_STATE");
    expect(error).toEqual({ code: "INVALID_STATE" });
    expect("message" in error).toBe(false);
    expect("source" in error).toBe(false);
    expect(Object.keys(error)).toEqual(["code"]);
  });

  it("omits empty strings and undefined under exactOptionalPropertyTypes", () => {
    const bothEmpty = makeError("EMPTY_FIELDS", "", "");
    expect(bothEmpty).toEqual({ code: "EMPTY_FIELDS" });
    expect("message" in bothEmpty).toBe(false);
    expect("source" in bothEmpty).toBe(false);

    const emptyMessage = makeError("ONLY_SOURCE", "", "parser.ts:42");
    expect(emptyMessage).toEqual({
      code: "ONLY_SOURCE",
      source: "parser.ts:42",
    });
    expect("message" in emptyMessage).toBe(false);
    expect("source" in emptyMessage).toBe(true);

    const undefinedMessage = makeError(
      "ONLY_SOURCE_2",
      undefined,
      "parser.ts:43",
    );
    expect(undefinedMessage).toEqual({
      code: "ONLY_SOURCE_2",
      source: "parser.ts:43",
    });
    expect("message" in undefinedMessage).toBe(false);

    const emptySource = makeError("ONLY_MESSAGE", "Something failed", "");
    expect(emptySource).toEqual({
      code: "ONLY_MESSAGE",
      message: "Something failed",
    });
    expect("message" in emptySource).toBe(true);
    expect("source" in emptySource).toBe(false);
  });

  it("preserves non-empty message and source with positional arguments", () => {
    const error = makeError("TIMEOUT", "Request timed out", "HttpClient.send");
    expect(error).toEqual({
      code: "TIMEOUT",
      message: "Request timed out",
      source: "HttpClient.send",
    });
  });

  it("supports options object form and sanitizes empty strings", () => {
    const full = makeError("CONFIG_ERROR", {
      message: "Missing key",
      source: "Config.load",
    });
    expect(full).toEqual({
      code: "CONFIG_ERROR",
      message: "Missing key",
      source: "Config.load",
    });

    const sanitized = makeError("CONFIG_ERROR", {
      message: "",
      source: "Config.load",
    });
    expect(sanitized).toEqual({
      code: "CONFIG_ERROR",
      source: "Config.load",
    });
    expect("message" in sanitized).toBe(false);

    const emptyOpts = makeError("CONFIG_ERROR", {
      message: undefined,
      source: "",
    });
    expect(emptyOpts).toEqual({ code: "CONFIG_ERROR" });
    expect("message" in emptyOpts).toBe(false);
    expect("source" in emptyOpts).toBe(false);
  });
});

describe("isOk and isErr type narrowing", () => {
  it("narrows Result branches accurately", () => {
    const success: Result<number, WsError<"BAD_INPUT">> = ok(10);
    const failure: Result<number, WsError<"BAD_INPUT">> = err(
      makeError("BAD_INPUT", "Expected positive integer"),
    );

    if (isOk(success)) {
      const doubled: number = success.value * 2;
      expect(doubled).toBe(20);
    } else {
      expect.unreachable("Expected ok result");
    }

    if (isErr(failure)) {
      const code: "BAD_INPUT" = failure.error.code;
      expect(code).toBe("BAD_INPUT");
    } else {
      expect.unreachable("Expected err result");
    }

    expect(isOk(failure)).toBe(false);
    expect(isErr(success)).toBe(false);
  });

  it("works as array filter predicates", () => {
    const items: ReadonlyArray<Result<number, WsError<"ERR">>> = [
      ok(1),
      err(makeError("ERR", "first")),
      ok(2),
      err(makeError("ERR", "second")),
    ];

    const values: number[] = items.filter(isOk).map((r) => r.value);
    const messages: Array<string | undefined> = items
      .filter(isErr)
      .map((r) => r.error.message);

    expect(values).toEqual([1, 2]);
    expect(messages).toEqual(["first", "second"]);
  });
});

describe("mapResult and andThen", () => {
  it("mapResult transforms ok values and short-circuits err values", () => {
    const okInput: Result<number, WsError<"FAIL">> = ok(7);
    const mapped = mapResult(okInput, (n) => `value=${n}`);
    expect(mapped).toEqual({ ok: true, value: "value=7" });

    const errInput: Result<number, WsError<"FAIL">> = err(makeError("FAIL"));
    const fn = vi.fn((n: number) => n * 2);
    const preserved = mapResult(errInput, fn);

    expect(fn).not.toHaveBeenCalled();
    expect(preserved).toBe(errInput);
  });

  it("andThen chains computations and composes error unions", () => {
    type ParseError = WsError<"PARSE_FAILED">;
    type RangeError = WsError<"OUT_OF_RANGE">;

    const parseIntStrict = (raw: string): Result<number, ParseError> => {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed)) {
        return err(makeError("PARSE_FAILED", `Not an integer: ${raw}`));
      }
      return ok(parsed);
    };

    const ensurePositive = (n: number): Result<number, RangeError> => {
      if (n <= 0) {
        return err(makeError("OUT_OF_RANGE", `Expected > 0, got ${n}`));
      }
      return ok(n);
    };

    const valid: Result<number, ParseError | RangeError> = andThen(
      parseIntStrict("42"),
      ensurePositive,
    );
    expect(valid).toEqual({ ok: true, value: 42 });

    const outOfRange = andThen(parseIntStrict("-3"), ensurePositive);
    expect(outOfRange).toEqual({
      ok: false,
      error: { code: "OUT_OF_RANGE", message: "Expected > 0, got -3" },
    });

    const spy = vi.fn(ensurePositive);
    const parseFailed = andThen(parseIntStrict("abc"), spy);
    expect(spy).not.toHaveBeenCalled();
    expect(parseFailed).toEqual({
      ok: false,
      error: { code: "PARSE_FAILED", message: "Not an integer: abc" },
    });
  });
});

describe("createErrorDisplayMap", () => {
  it("resolves known static entries and dynamic handlers", () => {
    const displayMap = createErrorDisplayMap({
      entries: {
        NOT_FOUND: {
          title: "Not found",
          message: "The requested resource could not be found.",
        },
        RATE_LIMITED: (error) => {
          const code: "RATE_LIMITED" = error.code;
          return {
            title: `Slow down (${code})`,
            message: error.message ?? "Too many requests. Try again later.",
          };
        },
      },
      fallback: (error) => ({
        title: "Unexpected error",
        message: error.message ?? `Unhandled error (${error.code})`,
      }),
    });

    expect(displayMap.has("NOT_FOUND")).toBe(true);
    expect(displayMap.has("RATE_LIMITED")).toBe(true);
    expect(displayMap.has("UNKNOWN_CODE")).toBe(false);

    const notFound = displayMap.resolve(makeError("NOT_FOUND"));
    expect(notFound).toEqual({
      title: "Not found",
      message: "The requested resource could not be found.",
    });

    const rateLimited = displayMap.resolve(
      makeError("RATE_LIMITED", "Retry after 30s", "ApiClient.fetch"),
    );
    expect(rateLimited).toEqual({
      title: "Slow down (RATE_LIMITED)",
      message: "Retry after 30s",
    });

    const rateLimitedDefault = displayMap.resolve(makeError("RATE_LIMITED"));
    expect(rateLimitedDefault).toEqual({
      title: "Slow down (RATE_LIMITED)",
      message: "Too many requests. Try again later.",
    });
  });

  it("routes unknown error codes and prototype property names to fallback", () => {
    const fallback = vi.fn(
      (error: WsError): ErrorDisplayEntry => ({
        title: "Unknown error",
        message: error.message ?? `Code: ${error.code}`,
      }),
    );

    const displayMap = createErrorDisplayMap({
      entries: {
        KNOWN: { title: "Known", message: "Handled" },
      },
      fallback,
    });

    const unknown = displayMap.resolve(makeError("NEW_SERVER_CODE", "Details"));
    expect(unknown).toEqual({ title: "Unknown error", message: "Details" });

    for (const protoKey of [
      "toString",
      "constructor",
      "valueOf",
      "__proto__",
    ]) {
      expect(displayMap.has(protoKey)).toBe(false);
      const resolved = displayMap.resolve(makeError(protoKey));
      expect(resolved).toEqual({
        title: "Unknown error",
        message: `Code: ${protoKey}`,
      });
    }

    expect(fallback).toHaveBeenCalledTimes(5);
  });

  it("supports custom display entry shapes and snapshots entries on creation", () => {
    interface CustomDisplay {
      readonly severity: "warn" | "error";
      readonly retryable: boolean;
      readonly summary: string;
    }

    const entries: Record<"OFFLINE", CustomDisplay> = {
      OFFLINE: {
        severity: "warn",
        retryable: true,
        summary: "Connection lost",
      },
    };

    const displayMap = createErrorDisplayMap<"OFFLINE", CustomDisplay>({
      entries,
      fallback: (error) => ({
        severity: "error",
        retryable: false,
        summary: error.message ?? error.code,
      }),
    });

    // External mutation after creation must not alter the map
    entries.OFFLINE = {
      severity: "error",
      retryable: false,
      summary: "Mutated",
    };

    expect(displayMap.resolve(makeError("OFFLINE"))).toEqual({
      severity: "warn",
      retryable: true,
      summary: "Connection lost",
    });
    expect(displayMap.resolve(makeError("OTHER"))).toEqual({
      severity: "error",
      retryable: false,
      summary: "OTHER",
    });
  });

  it("requires a fallback handler at compile time and runtime", () => {
    expect(() =>
      createErrorDisplayMap(
        // @ts-expect-error fallback is mandatory
        {
          entries: {
            KNOWN: { title: "Known", message: "Handled" },
          },
        },
      ),
    ).toThrow(TypeError);
  });
});
