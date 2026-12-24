/**
 * Web error boundary, native side (feature 076). On iOS and Android this does nothing: it
 * passes its children straight through. The browser's version is `WebErrorBoundary.web.js`.
 */
export default function WebErrorBoundary({ children }) {
  return children;
}
