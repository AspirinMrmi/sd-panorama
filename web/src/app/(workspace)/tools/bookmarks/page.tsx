import { listBookmarkCategoriesWithBookmarks } from "@/features/bookmarks/server/bookmark-queries";
import { requireUser } from "@/lib/authorization";
import { BookmarksWorkspace } from "@/features/bookmarks/components/bookmarks-workspace";

export default async function BookmarksPage() {
  const actor = await requireUser();
  const categories = await listBookmarkCategoriesWithBookmarks(actor);

  return <BookmarksWorkspace categories={categories} />;
}
