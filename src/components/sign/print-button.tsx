"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="h-12 gap-2 px-6 text-base">
      <Printer className="size-5" aria-hidden /> Print this sign
    </Button>
  );
}
