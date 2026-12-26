import { Linking } from 'react-native';
import { isWebUrl } from './web-url';

/** Abre no navegador do aparelho. Devolve falso se o endereço não for HTTPS ou se nada puder abri-lo. */
export const openUrl = async (url: string): Promise<boolean> => {
  if (!isWebUrl(url)) return false;
  return Linking.openURL(url).then(() => true, () => false);
};
