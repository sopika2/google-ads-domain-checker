import { describe, expect, it } from 'vitest';

import { earlyFailureOutput, fatalOutcome, redactInput, redactUrl } from '../src/runinfo.js';

describe('redactInput', () => {
    it('masks credentials in custom proxy URLs and secret-looking fields',
        () => {
            const redacted = redactInput({
                domains: ['nike.com'],
                proxyConfiguration: {
                    useApifyProxy: false,
                    proxyUrls: ['http://user:p%40ss@proxy.example:8000', 'socks5://token@host:1080', 'http://noproxy.example:8080'],
                },
                apiToken: 'abc',
            });
            expect(redacted).toEqual({
                domains: ['nike.com'],
                proxyConfiguration: {
                    useApifyProxy: false,
                    proxyUrls: ['http://***:***@proxy.example:8000', 'socks5://***@host:1080', 'http://noproxy.example:8080'],
                },
                apiToken: '***',
            });
        });

    it('leaves null and undefined alone', () => {
        expect(redactInput(null)).toBeNull();
        expect(redactUrl('Proxy responded with 407')).toBe('Proxy responded with 407');
        expect(redactUrl('failed via http://u:p@h:1')).toBe('failed via http://***:***@h:1');
    });
});

describe('earlyFailureOutput', () => {
    it('records the failure category and per-category counts, with secrets masked', () => {
        const started = new Date('2026-12-31T10:00:00Z');
        const out = earlyFailureOutput('proxy_configuration', 'bad proxy http://u:p@h:1', started, { targetsTotal: 3 }, new Date('2026-12-31T10:00:01Z'));
        expect(out).toEqual({
            status: 'failed',
            failure_category: 'proxy_configuration',
            failure_message: 'bad proxy http://***:***@h:1',
            errors_by_category: { proxy_configuration: 1 },
            targets_total: 3,
            invalid_inputs: 0,
            started_at: '2026-12-31T10:00:00.000Z',
            updated_at: '2026-12-31T10:00:01.000Z',
        });
    });
});

describe('fatalOutcome', () => {
    it('succeeds with a partial result when some targets were delivered, fails otherwise', () => {
        expect(fatalOutcome(5)).toBe('succeed_partial');
        expect(fatalOutcome(0)).toBe('fail');
    });
});
