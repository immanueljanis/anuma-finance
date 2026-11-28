import type { Metadata } from "next";
import { Suspense } from "react";
import { IdRecordView } from "@/components/id/id-record";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = {
  title: "Anuma ID · Anuma",
  description: "The public record of one Anuma ID: a verified person, never named.",
};

/** The public page of one Anuma ID. The address is runtime data, so it renders inside Suspense. */
export default function IdPage({ params }: PageProps<"/id/[address]">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-32 w-full" />
        </div>
      }
    >
      {params.then(({ address }) => (
        <IdRecordView address={address} />
      ))}
    </Suspense>
  );
}
