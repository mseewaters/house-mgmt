// src/services/apiError.js

/** The server's reason for refusing, or a general message if it could not be reached */
export function describeError(error) {
  const detail = error.response?.data?.detail
  if (Array.isArray(detail)) {
    return detail.map(({ loc, msg }) => `${loc.at(-1)}: ${msg}`.replaceAll('_', ' ')).join('. ')
  }
  return detail || "That didn't work. Check the connection and try again."
}
