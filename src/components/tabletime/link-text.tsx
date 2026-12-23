import { Fragment } from "react";

// A web address that wraps after a slash or a dash instead of in the middle of a word.
export function LinkText({ url }: { url: string }) {
  return (
    <span className="break-words">
      {url.split(/(?<=[/-])/).map((part, i) => (
        <Fragment key={i}>
          {part}
          <wbr />
        </Fragment>
      ))}
    </span>
  );
}
