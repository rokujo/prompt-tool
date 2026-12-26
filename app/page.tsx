import { Suspense } from "react";
import PromptToolClient from "@/components/PromptToolClient";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[920px] mx-auto px-4 py-12 text-sm text-ink-meta">
          読み込み中…
        </div>
      }
    >
      <PromptToolClient />
    </Suspense>
  );
}
