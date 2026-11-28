import { z } from "zod";
import { ApiError } from "./http.js";
// All column names and permitted filter values come from the module, never the request.
export function listQuery(
  input,
  { sortFields, searchFields = [], filters = {} },
) {
  const schema = z.strictObject({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(sortFields).default(sortFields[0]),
    direction: z.enum(["asc", "desc"]).default("asc"),
    search: z.string().trim().min(1).max(100).optional(),
    ...Object.fromEntries(
      Object.entries(filters).map(([field, values]) => [
        field,
        z.enum(values).optional(),
      ]),
    ),
  });
  const result = schema.safeParse(input);
  if (!result.success)
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid list parameters");
  const { page, limit, sort, direction, search, ...selected } = result.data;
  if (search && !searchFields.length)
    throw new ApiError(400, "VALIDATION_ERROR", "Search unavailable");
  const literal = search?.replace(/[\\%_]/g, (character) => "\\" + character);
  const where = {
    ...selected,
    ...(search
      ? {
          OR: searchFields.map((field) => ({
            [field]: { contains: literal, mode: "insensitive" },
          })),
        }
      : {}),
  };
  const orderBy = [{ [sort]: direction }];
  if (sort !== "id") orderBy.push({ id: "asc" });
  return {
    page,
    limit,
    query: { where, orderBy, skip: (page - 1) * limit, take: limit },
  };
}
export const paginated = (items, total, { page, limit }) => ({
  items,
  meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
});
