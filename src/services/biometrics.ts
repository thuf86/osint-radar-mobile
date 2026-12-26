import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

/** Aceita biometria ou, na falta dela, o PIN do aparelho. */
export const canLock = async (): Promise<boolean> =>
  Platform.OS !== 'web' && (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;

export const authenticate = async (promptMessage: string, cancelLabel: string): Promise<boolean> =>
  Platform.OS !== 'web' && (await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel })).success;
