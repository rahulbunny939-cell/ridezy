// Local fallback for the error reporter provided by Base44 hosting.
export function recordRouteError(request, error, routeId) {
  console.error(request.method, routeId, error);
}
