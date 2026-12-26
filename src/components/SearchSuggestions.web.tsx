/** Versão usada só no preview web de desenvolvimento. */
export const SearchSuggestions = ({ html, label }: { html: string; label: string }) => (
  <iframe title={label} srcDoc={html} sandbox="allow-popups" style={{ border: 0, height: 66, width: '100%' }} />
);
