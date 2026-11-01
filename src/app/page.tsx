import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">IHS Hackathon</h1>
      <p className="max-w-md text-lg text-muted-foreground">Something great is coming</p>
      <Button size="lg">Stay tuned</Button>
    </main>
  );
}
