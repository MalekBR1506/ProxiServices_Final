import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// The height of the keyboard while it is open, so a sheet can leave room for it.
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(show, (event) => setHeight(event.endCoordinates.height));
    const onHide = Keyboard.addListener(hide, () => setHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);
  return height;
}
