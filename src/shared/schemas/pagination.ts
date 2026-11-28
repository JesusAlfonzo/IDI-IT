export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ParsedOptionalPagination {
  enabled: boolean;
  page: number;
  pageSize: number;
  skip: number;
}

export function parseOptionalPagination(
  searchParams: URLSearchParams,
  defaultPageSize = 25,
  maxPageSize = 100
): ParsedOptionalPagination {
  const enabled = searchParams.has("page") || searchParams.has("pageSize");
  const rawPage = Number(searchParams.get("page") || 1);
  const rawSize = Number(searchParams.get("pageSize") || defaultPageSize);

  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize =
    Number.isInteger(rawSize) && rawSize > 0
      ? Math.min(maxPageSize, Math.max(10, rawSize))
      : defaultPageSize;

  return {
    enabled,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(safeTotal / Math.max(1, pageSize)));
  return {
    page,
    pageSize,
    total: safeTotal,
    totalPages,
  };
}
