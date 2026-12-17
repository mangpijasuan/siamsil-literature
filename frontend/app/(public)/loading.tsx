import Skeleton from "@/components/Skeleton";

// Shown while a page's data loads during navigation, in place of a blank screen. The header and navigation stay.
export default function PublicLoading() {
  return (
    <div className="page-state">
      <Skeleton label="Loading the page" lines={3} cards={3} />
    </div>
  );
}
