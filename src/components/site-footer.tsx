import Link from "next/link";

const row = "px-4 py-2 text-center text-sm print:hidden";
export const footerLink =
  "inline-flex min-h-11 items-center px-3 font-semibold text-navy underline-offset-4 hover:underline";

// Closes every page except the home page, which has its own footer. Not on paper.
export function SiteFooter({ children }: { children?: React.ReactNode }) {
  return (
    <footer className={row}>
      {children ?? (
        <Link href="/privacy" className={footerLink}>
          Privacy
        </Link>
      )}
    </footer>
  );
}
