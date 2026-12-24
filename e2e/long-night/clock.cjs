// Loaded into the local server before anything else: the server's clock follows the pretend night.
// The driver writes "<pretend ms> <real ms when set>" to NIGHT_CLOCK; time keeps ticking normally in between.
/* eslint-disable @typescript-eslint/no-require-imports */
const { openSync, readSync } = require("node:fs");
const RealDate = Date;
const file = openSync(process.env.NIGHT_CLOCK, "r");
const bytes = Buffer.alloc(27); // always the same length, written in one go
const now = () => {
  const [pretend, setAt] = bytes.toString("latin1", 0, readSync(file, bytes, 0, 27, 0)).split(" ").map(Number);
  return pretend + (RealDate.now() - setAt);
};
globalThis.Date = class Date extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(now());
    else super(...args);
  }
  // Next.js copies only a Date's own functions, so inherited ones have to be repeated here.
  static UTC(...args) {
    return RealDate.UTC(...args);
  }
  static parse(text) {
    return RealDate.parse(text);
  }
  static now() {
    return now();
  }
};
