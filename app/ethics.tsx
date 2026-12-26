import { ethics } from '@/i18n/legal';
import { LegalScreen } from '@/screens/LegalScreen';

export default function Route() {
  return <LegalScreen doc={ethics} />;
}
