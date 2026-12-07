import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import OfferEditor from "@/components/offers/OfferEditor";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Offer and costs" };

export default function OfferPage({ params }: PageProps<"/schools/[schoolId]/offer">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading offer…" />}>
        <AuthorizedOffer params={params} />
      </Suspense>
    </div>
  );
}

async function AuthorizedOffer({ params }: Pick<PageProps<"/schools/[schoolId]/offer">, "params">) {
  await requireUser();
  const { schoolId } = await params;
  return <OfferEditor schoolId={schoolId} />;
}
