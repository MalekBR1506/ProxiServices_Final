import { validationError, validationErrorResponse } from '@/lib/api-error';
import { isInTunisia, outsideTunisiaResponse, placeOf } from '@/lib/geo';
import { checkQueryCombination, providersQuerySchema } from '@/lib/search/params';
import { searchProviders } from '@/lib/search/query';

// Public route: search providers, with the category, governorate and area filters and the distance
// around a point. A point outside Tunisia is refused (400 OUTSIDE_TUNISIA, lib/geo, approximate).
// With a point, the answer also says where it is (`place`: its governorate and area), so the app can
// show "près de La Marsa" for the position of the phone or a pin (R26).
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = providersQuerySchema.safeParse(params);
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const conflicts = checkQueryCombination(parsed.data);
  if (conflicts) {
    return validationErrorResponse(conflicts);
  }

  const { lat, lng } = parsed.data;
  if (lat !== undefined && lng !== undefined && !isInTunisia({ latitude: lat, longitude: lng })) {
    return outsideTunisiaResponse();
  }

  const result = await searchProviders(parsed.data);
  if (lat === undefined || lng === undefined) return Response.json(result);
  return Response.json({ ...result, place: placeOf({ latitude: lat, longitude: lng }) });
}
