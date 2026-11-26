/// <reference types="vite/client" />

declare module '*.ino?raw' {
  const source: string;
  export default source;
}
