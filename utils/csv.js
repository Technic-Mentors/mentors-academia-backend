/**
 * Hand-rolled CSV string builder - no new npm dependency (CSV is plain text;
 * Excel opens it natively). Escapes a value only when it actually needs it
 * (contains a comma, quote, or newline), per RFC 4180.
 */
function escapeCsvValue(value) {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function toCsv(rows, columns) {
    const header = columns.map((c) => escapeCsvValue(c.label)).join(",");
    const lines = rows.map((row) => columns.map((c) => escapeCsvValue(typeof c.value === "function" ? c.value(row) : row[c.key])).join(","));
    return [header, ...lines].join("\n");
}

export function sendCsv(res, filename, csv) {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
}
