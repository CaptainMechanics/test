import type { SVGProps } from 'react';
interface Props extends SVGProps<SVGSVGElement> {
  type: string;
}
export default function DraftIcon({ type, className = '', ...rest }: Props) {
  return (
    <svg className={'super-icon ' + className} aria-hidden="true" {...rest}>
      <use href={'#' + type} />
    </svg>
  );
}
