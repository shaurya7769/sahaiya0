declare module 'tinyusdz/tinyusdz.js' {
  const init: (opts?: Record<string, unknown>) => Promise<any>;
  export default init;
}
declare module 'tinyusdz/tinyusdz.wasm?url' {
  const url: string;
  export default url;
}
