/**
 * Builds WHERE-clause fragments + bound params for an optional dateFrom/dateTo
 * query-string pair against one column - shared by every admin list endpoint
 * that supports date-range filtering (PROJECT_PLAN.md-style cross-module
 * convention, same as getPagination/paginatedResponse). Both bounds are
 * inclusive; dateTo is treated as the end of that calendar day so a single
 * day's dateFrom===dateTo still matches everything from that day.
 */
export function dateRangeConditions({ dateFrom, dateTo } = {}, column) {
    const clauses = [];
    const params = [];
    if (dateFrom) {
        clauses.push(`${column} >= ?`);
        params.push(`${dateFrom} 00:00:00`);
    }
    if (dateTo) {
        clauses.push(`${column} <= ?`);
        params.push(`${dateTo} 23:59:59`);
    }
    return { clauses, params };
}
