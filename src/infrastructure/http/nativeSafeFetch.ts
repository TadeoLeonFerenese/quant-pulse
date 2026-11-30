import { CapacitorHttp, type HttpOptions, type HttpResponse } from '@capacitor/core';
import type { FetchResult, HttpFetcherPort, SafeParseSchema } from '@/domain/integrity/ports';
import { DEFAULT_FETCH_TIMEOUT_MS } from '@/infrastructure/http/safeFetch';

export type CapacitorHttpGet = (options: HttpOptions) => Promise<HttpResponse>;

function isStrictHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractNativeErrorMessage(status: number, data: unknown): string {
  if (
    typeof data === 'object' &&
    data !== null &&
    'error' in data &&
    typeof data.error === 'object' &&
    data.error !== null &&
    'message' in data.error &&
    typeof data.error.message === 'string' &&
    data.error.message.trim().length > 0
  ) {
    return data.error.message;
  }
  return `HTTP ${String(status)}`;
}

const TIMEOUT_SENTINEL = Symbol('NATIVE_HTTP_TIMEOUT');

export function createCapacitorNativeFetcher(
  nativeGet: CapacitorHttpGet = (options) => CapacitorHttp.get(options),
): HttpFetcherPort {
  return {
    async fetchJson<T>(
      url: string,
      schema: SafeParseSchema<T>,
      timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    ): Promise<FetchResult<T>> {
      if (!isStrictHttpsUrl(url)) {
        return {
          ok: false,
          code: 'INSECURE_URL',
          message: 'Only strict HTTPS URLs are allowed',
        };
      }

      let timerId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<typeof TIMEOUT_SENTINEL>((resolve) => {
        timerId = setTimeout(() => {
          resolve(TIMEOUT_SENTINEL);
        }, timeoutMs);
      });

      try {
        const raceOutcome = await Promise.race([
          nativeGet({
            url,
            headers: { Accept: 'application/json' },
            connectTimeout: timeoutMs,
            readTimeout: timeoutMs,
            responseType: 'json',
          }),
          timeoutPromise,
        ]);

        if (raceOutcome === TIMEOUT_SENTINEL) {
          return {
            ok: false,
            code: 'TIMEOUT',
            message: `Request timed out after ${String(timeoutMs)}ms`,
          };
        }

        if (raceOutcome.status < 200 || raceOutcome.status >= 300) {
          return {
            ok: false,
            code: 'HTTP_ERROR',
            message: extractNativeErrorMessage(raceOutcome.status, raceOutcome.data),
          };
        }

        let rawJson: unknown = raceOutcome.data;
        if (typeof rawJson === 'string') {
          try {
            rawJson = JSON.parse(rawJson) as unknown;
          } catch {
            return {
              ok: false,
              code: 'INVALID_PAYLOAD',
              message: 'Response body is not valid JSON',
            };
          }
        }

        const parsed = schema.safeParse(rawJson);
        if (!parsed.success) {
          return {
            ok: false,
            code: 'INVALID_PAYLOAD',
            message: parsed.error.message,
          };
        }

        return { ok: true, data: parsed.data };
      } catch (error: unknown) {
        return {
          ok: false,
          code: 'NETWORK_ERROR',
          message: error instanceof Error ? error.message : 'Native network error',
        };
      } finally {
        if (timerId !== undefined) {
          clearTimeout(timerId);
        }
      }
    },
  };
}
