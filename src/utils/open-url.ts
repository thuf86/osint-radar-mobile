import { Linking } from 'react-native';
import { isWebUrl } from './web-url';

export const openUrl = (url: string): void => {
  if (isWebUrl(url)) Linking.openURL(url).catch(() => undefined);
};
