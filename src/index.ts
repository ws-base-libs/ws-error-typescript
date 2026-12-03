export interface WsError<Code extends string = string> {
  readonly code: Code;
  readonly message?: string; // present or absent, never ""
  readonly source?: string; // e.g. "ModelSystem.initialize" or "file.ts:12"
}

export type Result<T, E extends WsError = WsError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never>;
export function ok(): Result<void, never>;
export function ok<T>(value?: T): Result<T | undefined, never> {
  return { ok: true, value };
}

export function err<E extends WsError>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function isOk<T, E extends WsError>(
  result: Result<T, E>,
): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

export function isErr<T, E extends WsError>(
  result: Result<T, E>,
): result is { readonly ok: false; readonly error: E } {
  return !result.ok;
}

export interface MakeErrorOptions {
  readonly message?: string | undefined;
  readonly source?: string | undefined;
}

export function makeError<Code extends string>(
  code: Code,
  message?: string | undefined,
  source?: string | undefined,
): WsError<Code>;
export function makeError<Code extends string>(
  code: Code,
  options: MakeErrorOptions,
): WsError<Code>;
export function makeError<Code extends string>(
  code: Code,
  messageOrOptions?: string | MakeErrorOptions,
  source?: string,
): WsError<Code> {
  let rawMessage: string | undefined;
  let rawSource: string | undefined;

  if (typeof messageOrOptions === "object" && messageOrOptions !== null) {
    rawMessage = messageOrOptions.message;
    rawSource = messageOrOptions.source;
  } else {
    rawMessage = messageOrOptions;
    rawSource = source;
  }

  const message =
    rawMessage !== undefined && rawMessage.length > 0 ? rawMessage : undefined;
  const sourceValue =
    rawSource !== undefined && rawSource.length > 0 ? rawSource : undefined;

  if (message !== undefined && sourceValue !== undefined) {
    return { code, message, source: sourceValue };
  }
  if (message !== undefined) {
    return { code, message };
  }
  if (sourceValue !== undefined) {
    return { code, source: sourceValue };
  }
  return { code };
}

export function mapResult<T, U, E extends WsError>(
  result: Result<T, E>,
  fn: (value: T) => U,
): Result<U, E> {
  if (!result.ok) {
    return result;
  }
  return ok(fn(result.value));
}

export function andThen<T, U, E1 extends WsError, E2 extends WsError = E1>(
  result: Result<T, E1>,
  fn: (value: T) => Result<U, E2>,
): Result<U, E1 | E2> {
  if (!result.ok) {
    return result;
  }
  return fn(result.value);
}

export interface ErrorDisplayEntry {
  readonly title: string;
  readonly message: string;
}

export type ErrorDisplayHandler<TDisplay, Code extends string = string> =
  | TDisplay
  | ((error: WsError<Code>) => TDisplay);

export interface ErrorDisplayMapConfig<
  Code extends string,
  TDisplay = ErrorDisplayEntry,
> {
  readonly entries: {
    readonly [K in Code]: ErrorDisplayHandler<TDisplay, K>;
  };
  readonly fallback: (error: WsError) => TDisplay;
}

export interface ErrorDisplayMap<TDisplay = ErrorDisplayEntry> {
  resolve(error: WsError): TDisplay;
  has(code: string): boolean;
}

export function createErrorDisplayMap<
  Code extends string,
  TDisplay = ErrorDisplayEntry,
>(config: ErrorDisplayMapConfig<Code, TDisplay>): ErrorDisplayMap<TDisplay> {
  const { entries, fallback } = config;
  if (typeof fallback !== "function") {
    throw new TypeError("createErrorDisplayMap requires a fallback function");
  }

  const lookup = new Map<string, ErrorDisplayHandler<TDisplay, string>>();
  for (const [key, handler] of Object.entries(entries)) {
    lookup.set(key, handler as ErrorDisplayHandler<TDisplay, string>);
  }

  return {
    resolve(error: WsError): TDisplay {
      if (lookup.has(error.code)) {
        const handler = lookup.get(error.code) as ErrorDisplayHandler<
          TDisplay,
          string
        >;
        if (typeof handler === "function") {
          return (handler as (err: WsError) => TDisplay)(error);
        }
        return handler;
      }
      return fallback(error);
    },
    has(code: string): boolean {
      return lookup.has(code);
    },
  };
}
