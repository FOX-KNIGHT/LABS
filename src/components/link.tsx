import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * next/link, except a page is fetched when a link is tapped and not when it scrolls into view.
 * Almost every page here is personal (it reads who is signed in), so each early fetch would be a server call
 * and a few database reads for a page the person may never open. Pass prefetch to turn it back on for one link.
 */
export default function Link({ prefetch = false, ...rest }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...rest} />;
}
