import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const MAX_SIDE = 2048;
export const MAX_BYTES = 5 * 1024 * 1024;

/** Reduz e recodifica em JPEG no aparelho, o que também descarta EXIF e GPS antes do envio. */
export async function prepareImage(uri: string, width: number, height: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const rendered = await context.renderAsync();
  return (await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri;
}
