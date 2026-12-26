import { RateLimitService } from './rate-limit.service';

describe('RateLimitService', () => {
  let limiter: RateLimitService;

  beforeEach(() => {
    limiter = new RateLimitService();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-26T10:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('allows requests up to the limit and counts down the remainder', () => {
    const first = limiter.hit('k', 3, 60_000);
    const second = limiter.hit('k', 3, 60_000);
    const third = limiter.hit('k', 3, 60_000);

    expect(first).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
    expect(second.remaining).toBe(1);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
  });

  it('blocks the request over the limit and reports the wait', () => {
    limiter.hit('k', 2, 60_000);
    limiter.hit('k', 2, 60_000);
    const blocked = limiter.hit('k', 2, 60_000);

    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it('keeps separate counters per key', () => {
    limiter.hit('ip-a', 1, 60_000);
    const otherKey = limiter.hit('ip-b', 1, 60_000);

    expect(otherKey.allowed).toBe(true);
    expect(limiter.hit('ip-a', 1, 60_000).allowed).toBe(false);
  });

  it('allows again once the window has passed', () => {
    limiter.hit('k', 1, 60_000);
    expect(limiter.hit('k', 1, 60_000).allowed).toBe(false);

    jest.setSystemTime(new Date('2026-12-26T10:01:01.000Z'));
    expect(limiter.hit('k', 1, 60_000).allowed).toBe(true);
  });

  it('resets one key or every key', () => {
    limiter.hit('a', 1, 60_000);
    limiter.hit('b', 1, 60_000);

    limiter.reset('a');
    expect(limiter.hit('a', 1, 60_000).allowed).toBe(true);
    expect(limiter.hit('b', 1, 60_000).allowed).toBe(false);

    limiter.reset();
    expect(limiter.hit('b', 1, 60_000).allowed).toBe(true);
  });
});
