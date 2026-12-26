import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/** Pastas de cache onde o Expo deixa a foto escolhida, a versão reduzida e os PDFs exportados. */
const FOLDERS = ['ImagePicker', 'ImageManipulator', 'Print'];

/** Roda ao abrir o app e ao apagar o histórico, para nenhum dado de consulta sobreviver à sessão. */
export function clearTempFiles(): void {
  if (Platform.OS === 'web') return;
  for (const name of FOLDERS) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {
      // Um arquivo em uso é removido na próxima abertura do app.
    }
  }
}

/** Só apaga dentro do cache do app: a foto original da galeria nunca é tocada. */
export function discardTempFile(uri: string): void {
  if (Platform.OS === 'web' || !uri.startsWith(Paths.cache.uri)) return;
  try {
    new File(uri).delete();
  } catch {
    // Já removido pelo sistema.
  }
}
