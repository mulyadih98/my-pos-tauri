import React from 'react';
import { Link as RouterLink, type LinkProps as RouterLinkProps } from 'react-router-dom';

type NextLinkProps = Omit<RouterLinkProps, 'to'> & {
  href: string;
  prefetch?: boolean;
};

export default function Link({ href, prefetch: _prefetch, ...rest }: NextLinkProps) {
  return <RouterLink to={href} {...rest} />;
}
