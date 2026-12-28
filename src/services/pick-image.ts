import * as ImagePicker from 'expo-image-picker';
import { withExternalActivity } from './external-activity';
import { prepareImage } from './image';
import { discardTempFile } from './temp-files';

const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };

export class CameraDenied extends Error {}

/** Devolve uma cópia reduzida e sem metadados, ou nulo se a pessoa desistir. */
export async function pickImage(source: 'camera' | 'gallery', onOpening: () => void = () => {}): Promise<string | null> {
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new CameraDenied();
  const picked = await withExternalActivity(() =>
    source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
  const asset = picked.assets?.[0];
  if (!asset) return null;
  onOpening();
  try {
    return await prepareImage(asset.uri, asset.width, asset.height);
  } finally {
    discardTempFile(asset.uri);
  }
}
