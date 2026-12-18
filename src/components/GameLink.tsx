import { Link, useLocation, type LinkProps } from 'react-router-dom';

// Keep a route back to the originating library through chains of related games.
export function GameLink(props: LinkProps) {
  const { pathname, state } = useLocation();
  const origin = state?.libraryDepth ?? 0;
  let libraryDepth = origin;
  if (pathname === '/') libraryDepth = 1;
  else if (origin && props.to !== pathname) libraryDepth += 1;
  return <Link {...props} state={{ libraryDepth }} />;
}
