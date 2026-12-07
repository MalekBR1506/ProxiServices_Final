import { HistoryLink } from '@/components/admin/HistoryLink';
import { DevAuthPanel } from '@/components/auth/DevAuthPanel';
import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';

export default function OverviewScreen() {
  return (
    <PlaceholderScreen title="Résumé">
      <HistoryLink />
      {/* Developer shortcuts (sign out...): not in production builds. */}
      <DevAuthPanel />
    </PlaceholderScreen>
  );
}
