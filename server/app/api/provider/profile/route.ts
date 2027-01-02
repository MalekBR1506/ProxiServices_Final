import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { isInTunisia, outsideTunisiaResponse } from '@/lib/geo';
import { getMyProfile, updateProfile } from '@/lib/providers/service';
import { profileNotFound, unknownCategories, withNoStore } from '@/lib/providers/responses';
import { profileUpdateSchema } from '@/lib/validation/provider';
import { serviceAreaPoints } from '@/lib/validation/service-area';

// Provider route: the profile of the logged-in provider, with its categories. Answers 200 { profile }.
// The profile is always the caller's own: it is found from the logged-in user, never from an id.
// See docs/api-contract.md, "Provider profile".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const profile = await getMyProfile(user.id);
  if (profile === null) return profileNotFound();

  return authJson({ profile }, 200);
}

// Provider route: a PARTIAL update of the profile. Only the fields that are sent change, and at least
// one must be sent. `status`, `ratingAvg`, `ratingCount` and `userId` can never be changed here: they
// are not part of the schema, so they are ignored. Answers 200 { profile } (the profile after the update).
//  - 400 VALIDATION_ERROR: a field breaks a rule, the body is not a JSON object, or a category does
//    not exist (`fields.categoryIds`).
//  - 400 OUTSIDE_TUNISIA: the position (latitude + longitude), the centre of the service area circle
//    or a corner of its polygon is not in Tunisia (lib/geo, approximate).
// The governorate and the area of the profile are derived from the position (see updateProfile).
export async function PUT(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = profileUpdateSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const { latitude, longitude } = parsed.data;
  if (latitude !== undefined && longitude !== undefined && !isInTunisia({ latitude, longitude })) {
    return withNoStore(outsideTunisiaResponse());
  }
  const { serviceArea } = parsed.data;
  if (serviceArea && !serviceAreaPoints(serviceArea).every((point) => isInTunisia(point))) {
    return withNoStore(outsideTunisiaResponse());
  }

  const result = await updateProfile(user.id, parsed.data);
  switch (result.kind) {
    case 'updated':
      return authJson({ profile: result.profile }, 200);
    case 'not-found':
      return profileNotFound();
    case 'unknown-categories':
      return unknownCategories(result.ids);
  }
}
