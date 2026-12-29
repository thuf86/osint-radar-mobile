import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { device } from './device';
import { withExternalActivity } from './external-activity';

export interface PickedFile { uri: string; name: string; /** -1 quando o sistema não informa. */ size: number; bytes: () => Promise<Uint8Array> }

/** Abre o seletor do sistema e devolve o nome que a pessoa viu, não o código interno do Android. */
export async function pickFile(): Promise<PickedFile | null> {
  const picked = await withExternalActivity(() => File.pickFileAsync({ mimeTypes: ['*/*'] }));
  if (picked.canceled) return null;
  const file = picked.result;
  const { name, size } = Platform.OS === 'web' ? { name: file.name, size: file.size ?? -1 } : await device.describe(file.uri);
  return { uri: file.uri, name, size, bytes: () => file.bytes() };
}
