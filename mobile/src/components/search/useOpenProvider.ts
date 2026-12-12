import { useRouter } from 'expo-router';

// Opens the provider screen (app/provider/[id].tsx). `id` is the id of the provider profile.
export function useOpenProvider(): (id: string) => void {
  const router = useRouter();
  return (id) => router.push({ pathname: '/provider/[id]', params: { id } });
}
