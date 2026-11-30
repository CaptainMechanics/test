/// <reference types="@umijs/max/typings" />
declare module '*.less' {
  const classes: Record<string, string>;
  export default classes;
}
declare module '*.png' {
  const url: string;
  export default url;
}
