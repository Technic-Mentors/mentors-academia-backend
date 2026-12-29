const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Reads page/limit from a request query, clamps them, and returns the
 * values needed to build a paginated SQL query (LIMIT/OFFSET) - no
 * pagination library, per the approved plan (PROJECT_PLAN.md §15.1).
 */
export function getPagination(query = {}) {
    let page = parseInt(query.page, 10);
    let limit = parseInt(query.limit, 10);

    if (!Number.isInteger(page) || page < 1) page = 1;
    if (!Number.isInteger(limit) || limit < 1) limit = DEFAULT_LIMIT;
    if (limit > MAX_LIMIT) limit = MAX_LIMIT;

    const offset = (page - 1) * limit;

    return { page, limit, offset };
}

/**
 * Builds the shared pagination metadata envelope from a COUNT(*) result.
 */
export function buildPaginationMeta(totalRecords, page, limit) {
    const totalPages = totalRecords === 0 ? 0 : Math.ceil(totalRecords / limit);

    return {
        currentPage: page,
        limit,
        totalRecords,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
    };
}

/**
 * Wraps a list + total count into the standard { success, data, pagination } envelope.
 */
export function paginatedResponse(data, totalRecords, page, limit) {
    return {
        success: true,
        data,
        pagination: buildPaginationMeta(totalRecords, page, limit)
    };
}
