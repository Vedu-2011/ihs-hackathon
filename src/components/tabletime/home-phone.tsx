import Image from "next/image";
import ready from "@/app/home/phone-ready.webp";
import { cn } from "@/lib/utils";

// The guest's own screen, called to the coral table in the room beside it. A real screen.
export function HomePhone({ className }: { className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[1.1rem] bg-navy p-1 lg:rounded-[2rem] lg:p-2", className)}>
      <Image
        src={ready}
        alt="A guest's phone: Your table is ready, Table 6"
        sizes="(min-width: 1024px) 280px, (min-width: 640px) 220px, 140px"
        loading="eager"
        className="w-full rounded-[0.9rem] lg:rounded-[1.5rem]"
      />
    </div>
  );
}
