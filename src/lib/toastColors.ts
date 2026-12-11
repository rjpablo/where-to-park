/**
 * Toast backgrounds from the five-stripe palette, left to right:
 * #CC3300, #FF9966, #FFCC00, #99CC33, #339900.
 * Error, info, and success use the red-orange, the yellow, and the green.
 * Yellow and green are too light for white text, so those toasts use dark text.
 */
const text = { inverse: '#ffffff', primary: '#111827' };

export function toastAppearance(kind: 'success' | 'error' | 'info'): {
  backgroundColor: string;
  color: string;
} {
  if (kind === 'error') {
    return { backgroundColor: '#CC3300', color: text.inverse };
  }
  if (kind === 'success') {
    return { backgroundColor: '#339900', color: text.primary };
  }
  return { backgroundColor: '#FFCC00', color: text.primary };
}
