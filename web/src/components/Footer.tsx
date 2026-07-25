import { Code2 } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-white/8 py-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:px-6">
        <p className="font-mono text-[11px] text-zinc-500">
          fieldbox-sensor-eda / 5 sensors / 42,712 readings / recomputed client side
        </p>
        <a
          href="https://github.com/HarshMehta9000/Fieldbox-Sensor-EDA"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 transition-colors hover:text-white sm:ml-auto"
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden />
          HarshMehta9000/Fieldbox-Sensor-EDA
        </a>
      </div>
    </footer>
  );
}
