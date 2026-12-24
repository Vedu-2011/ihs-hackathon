import Image from "next/image";
import ready from "@/app/home/phone-ready.webp";
import waiting from "@/app/home/phone-waiting.webp";
import { cn } from "@/lib/utils";

// The guest's own screen, twice: their place in line, then "Your table is ready!" the moment table 6
// lights up in the room behind it. The second slides up over the first, so their words never overlap. Real screens of the same guest.
export function HomePhone({ className }: { className?: string }) {
  const sizes = "(min-width: 1024px) 280px, (min-width: 640px) 220px, 140px";
  return (
    <div className={cn("overflow-hidden rounded-[1.1rem] bg-navy p-1 shadow-lift lg:rounded-[2rem] lg:p-2", className)}>
      <div className="relative overflow-hidden rounded-[0.9rem] lg:rounded-[1.5rem]">
        <Image src={waiting} alt="" sizes={sizes} loading="eager" className="w-full" />
        <Image
          src={ready}
          alt="A guest's phone: Your table is ready, Table 6"
          sizes={sizes}
          loading="eager"
          className="absolute inset-0 w-full motion-safe:animate-screen-up"
          style={{ animationDelay: "2200ms" }}
        />
      </div>
    </div>
  );
}
