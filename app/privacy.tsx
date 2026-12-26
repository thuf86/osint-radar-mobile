import { privacy } from '@/i18n/legal';
import { LegalScreen } from '@/screens/LegalScreen';

export default function Route() {
  return <LegalScreen doc={privacy} />;
}
