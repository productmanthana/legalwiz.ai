import { cn } from "@/lib/utils";

/**
 * The official "powered by IKanoon" mark. Indian Kanoon's API terms require it
 * wherever their search results or documents are shown, unaltered — so it is
 * displayed at its natural size, never cropped or recoloured.
 */
export function KanoonAttribution({ className }: { className?: string }) {
  return (
    <a href="https://indiankanoon.org" target="_blank" rel="noreferrer" className={cn("inline-block align-middle", className)} data-testid="kanoon-attribution">
      <picture>
        <source media="(max-width: 640px)" srcSet={`${import.meta.env.BASE_URL}ikanoon-powered-mobile.png`} width={28} height={42} />
        <img src={`${import.meta.env.BASE_URL}ikanoon-powered.png`} alt="Powered by IKanoon" width={150} height={61} />
      </picture>
    </a>
  );
}
