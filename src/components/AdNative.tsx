// Web (and any non-native) build: AdMob is native-only, so this renders nothing and
// the native SDK is never imported. The Android ad is AdNative.native.tsx.

export type AdNativeProps = {
  testID?: string;
};

export function AdNative(_props: AdNativeProps): null {
  return null;
}
