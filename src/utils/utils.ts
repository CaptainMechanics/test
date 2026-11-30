export const isDebug = () => process.env.NODE_ENV !== 'production';
export const objectIsNull = (value: object | null | undefined) =>
  !value || Object.keys(value).length === 0;
export function getDomTotalH(element: HTMLElement | null) {
  if (!element) return 0;
  const style = getComputedStyle(element);
  return (
    element.offsetHeight +
    (parseFloat(style.marginTop) || 0) +
    (parseFloat(style.marginBottom) || 0)
  );
}
