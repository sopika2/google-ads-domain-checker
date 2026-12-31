/**
 * Helpers for logging and early-failure reporting. Pure, no Apify dependency.
 */

const SECRET_KEY_RE = /pass(word)?|secret|token|api[-_]?key|authorization|credential/i;

/** Hide credentials in a proxy URL or any URL with userinfo: http://user:pass@host -> http://***:***@host */
export function redactUrl(url: string): string {
    return url.replace(/([a-z][a-z0-9+.-]*:\/\/)([^\s/@]+)@/gi, (_m, scheme: string, userinfo: string) => {
        return `${scheme}${userinfo.includes(':') ? '***:***' : '***'}@`;
    });
}

/** Deep copy of the input that is safe to log: proxy credentials and secret-looking fields are masked. */
export function redactInput(input: unknown, depth = 0): unknown {
    if (depth > 6) return '[truncated]';
    if (typeof input === 'string') return redactUrl(input);
    if (Array.isArray(input)) return input.map((v) => redactInput(v, depth + 1));
    if (input && typeof input === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
            out[k] = SECRET_KEY_RE.test(k) && v !== undefined && v !== null ? '***' : redactInput(v, depth + 1);
        }
        return out;
    }
    return input;
}

export type FailureCategory =
    | 'invalid_input'
    | 'no_targets'
    | 'invalid_region'
    | 'proxy_configuration'
    | 'state_store'
    | 'pricing_config'
    | 'rate_limited'
    | 'transport_failure'
    | 'target_errors'
    | 'internal_error';

export interface EarlyFailureOutput {
    status: 'failed';
    failure_category: FailureCategory;
    failure_message: string;
    errors_by_category: Partial<Record<FailureCategory, number>>;
    targets_total: number;
    invalid_inputs: number;
    started_at: string;
    updated_at: string;
}

/** OUTPUT record written when a run fails before any target is processed, so the metrics record always exists. */
export function earlyFailureOutput(
    category: FailureCategory,
    message: string,
    startedAt: Date,
    extra: { targetsTotal?: number; invalidInputs?: number } = {},
    now: Date = new Date(),
): EarlyFailureOutput {
    return {
        status: 'failed',
        failure_category: category,
        failure_message: redactUrl(message),
        errors_by_category: { [category]: 1 },
        targets_total: extra.targetsTotal ?? 0,
        invalid_inputs: extra.invalidInputs ?? 0,
        started_at: startedAt.toISOString(),
        updated_at: now.toISOString(),
    };
}

/**
 * Decide how a run ends when the client stopped it after too many consecutive blocks or transport failures.
 * If any target was delivered, the run succeeds (partial result, the rest carry error rows);
 * only a run that delivered nothing fails.
 */
export function fatalOutcome(deliveredTargets: number): 'succeed_partial' | 'fail' {
    return deliveredTargets > 0 ? 'succeed_partial' : 'fail';
}
