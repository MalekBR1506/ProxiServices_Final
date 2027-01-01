import { api } from './api';

// An admin removes the profile photo of a provider (DELETE /api/admin/providers/{id}/avatar, see
// docs/api-contract.md, "Admin"). `providerId` is the id of the provider profile, like the other admin
// provider routes. The provider then shows their initials and can send a new photo.
export function adminPhotoPath(providerId: string): string {
  return `/api/admin/providers/${encodeURIComponent(providerId)}/avatar`;
}

export async function removeProviderPhoto(providerId: string): Promise<void> {
  await api.delete(adminPhotoPath(providerId));
}
