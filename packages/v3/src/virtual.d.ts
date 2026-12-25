/** The builders' script, however the page comes by it (vite.config.ts). */
declare module 'virtual:builder' {
  const Builder: new (o?: { readonly name?: string }) => Worker;
  export default Builder;
}
