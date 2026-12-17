export function Link({
  href,
  children,
  openInNewTab = false,
}: {
  href: string | undefined;
  children: React.ReactNode | string;
  openInNewTab?: boolean;
}): React.ReactNode {
  return openInNewTab ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <a href={href}>{children}</a>
  );
}
