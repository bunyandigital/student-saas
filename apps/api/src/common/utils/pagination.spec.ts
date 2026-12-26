import { paginated, resolvePagination } from './pagination';

describe('resolvePagination', () => {
  it('uses the defaults when nothing is passed', () => {
    expect(resolvePagination({})).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });

  it('computes skip from page and limit', () => {
    expect(resolvePagination({ page: '3', limit: '25' })).toEqual({ page: 3, limit: 25, skip: 50, take: 25 });
  });

  it('caps the limit at the maximum so one request cannot pull the whole table', () => {
    expect(resolvePagination({ limit: '5000' }).limit).toBe(100);
    expect(resolvePagination({ limit: '5000' }, 20, 50).limit).toBe(50);
  });

  it('never returns a page below 1 or a negative limit', () => {
    expect(resolvePagination({ page: '-4', limit: '-5' })).toEqual({ page: 1, limit: 1, skip: 0, take: 1 });
    expect(resolvePagination({ page: '0', limit: '0' })).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });

  it('falls back to the defaults for non-numeric input', () => {
    expect(resolvePagination({ page: 'abc', limit: 'xyz' })).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });
});

describe('paginated', () => {
  it('reports at least one page even when the list is empty', () => {
    expect(paginated([], 0, 1, 20).totalPages).toBe(1);
  });

  it('rounds the page count up', () => {
    expect(paginated(new Array(20).fill(0), 41, 2, 20)).toMatchObject({ total: 41, page: 2, limit: 20, totalPages: 3 });
  });
});
