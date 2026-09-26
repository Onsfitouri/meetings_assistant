import 'reflect-metadata';
import { paginate, PaginationDto } from './pagination.dto';

// Tests purs de la fonction paginate() — zéro dépendance externe
describe('paginate()', () => {
  it('should compute correct meta for first page', () => {
    const result = paginate(['a', 'b', 'c'], 25, 1, 10);

    expect(result.data).toEqual(['a', 'b', 'c']);
    expect(result.meta).toEqual({
      total: 25,
      page: 1,
      limit: 10,
      lastPage: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it('should compute correct meta for last page', () => {
    const result = paginate(['z'], 21, 3, 10);

    expect(result.meta.lastPage).toBe(3);
    expect(result.meta.hasNextPage).toBe(false);
    expect(result.meta.hasPreviousPage).toBe(true);
  });

  it('should handle middle page correctly', () => {
    const result = paginate(Array(10).fill('x'), 30, 2, 10);

    expect(result.meta.page).toBe(2);
    expect(result.meta.hasNextPage).toBe(true);
    expect(result.meta.hasPreviousPage).toBe(true);
  });

  it('should handle empty results gracefully', () => {
    const result = paginate([], 0, 1, 10);

    expect(result.data).toHaveLength(0);
    expect(result.meta.total).toBe(0);
    expect(result.meta.lastPage).toBe(0);
    expect(result.meta.hasNextPage).toBe(false);
    expect(result.meta.hasPreviousPage).toBe(false);
  });

  it('should handle single-page result', () => {
    const result = paginate([1, 2, 3], 3, 1, 10);

    expect(result.meta.lastPage).toBe(1);
    expect(result.meta.hasNextPage).toBe(false);
    expect(result.meta.hasPreviousPage).toBe(false);
  });

  it('should preserve data order', () => {
    const data = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const result = paginate(data, 100, 1, 10);

    expect(result.data[0].id).toBe(1);
    expect(result.data[2].id).toBe(3);
  });
});
