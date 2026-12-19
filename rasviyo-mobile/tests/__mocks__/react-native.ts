export const Platform = { OS: 'ios', select: (obj: any) => obj.ios ?? obj.default };
export const StyleSheet = {
  create: <T,>(styles: T): T => styles,
  absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
};
export const View = 'View';
export const Text = 'Text';
export const Pressable = 'Pressable';
export const ScrollView = 'ScrollView';
export const TextInput = 'TextInput';
export const Image = 'Image';
export const Modal = 'Modal';
export const Switch = 'Switch';
export const ActivityIndicator = 'ActivityIndicator';
export const KeyboardAvoidingView = 'KeyboardAvoidingView';
export const RefreshControl = 'RefreshControl';
export const Linking = { openURL: jest.fn(() => Promise.resolve()) };
export const Animated = {
  Value: jest.fn(() => ({})),
  View: 'Animated.View',
  spring: jest.fn(() => ({ start: jest.fn() })),
  timing: jest.fn(() => ({ start: jest.fn() })),
  parallel: jest.fn(() => ({ start: jest.fn() })),
};
