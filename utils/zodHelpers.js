import { z } from "zod";

/**
 * Multipart/form-data (used wherever a route also accepts a file upload)
 * can't carry a real array or object the way a JSON body can - the client
 * sends it as a JSON-encoded string in a single field instead. This accepts
 * either: a real array/object (plain JSON requests, unchanged) or a JSON
 * string that gets parsed before the inner schema validates it.
 */
function jsonAware(innerSchema) {
    return z.preprocess((value) => {
        if (typeof value === "string") {
            try {
                return JSON.parse(value);
            } catch (error) {
                return value; // let the inner schema produce the real validation error
            }
        }
        return value;
    }, innerSchema);
}

export const jsonArray = (itemSchema) => jsonAware(z.array(itemSchema));
export const jsonObject = (valueSchema) => jsonAware(z.record(valueSchema));

/**
 * A checkbox sent over multipart/form-data arrives as the string "true"/"false"
 * (or is left out entirely when unchecked and never submitted). z.coerce.boolean()
 * is unsafe here because Boolean("false") is true. undefined passes through
 * unchanged so a partial update that never touches this field doesn't reset it.
 */
export const booleanish = () =>
    z.preprocess((value) => (value === undefined ? undefined : value === true || value === "true" || value === "1"), z.boolean());
