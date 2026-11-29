import Image from "next/image";
import Link from "next/link";

import { searchAnime, isLocalData, watchPath } from "@/lib/local-data";
import { cleanString } from "@/lib/utils";
import { HiOutlinePlay, HiStar, HiOutlineMagnifyingGlass } from "react-icons/hi2";

import "../_components/dataFeedRow/index.css";

export const dynamic = "force-dynamic";

type SearchParams = {
  q?: string;
  genre?: string;
  tag?: string;
  year?: string;
  season?: string;
  status?: string;
  format?: string;
  sort?: string;
  page?: string;
};

const PAGE_SIZE = 24;

function buildHref(params: SearchParams, patch: Partial<SearchParams>) {
  const merged = { ...params, ...patch };
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) search.set(key, String(value));
  }
  const query = search.toString();
  return `/search${query ? `?${query}` : ""}`;
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const q = (params.q || "").trim();
  const page = Math.max(1, Number(params.page) || 1);

  let results: ReturnType<typeof searchAnime>["results"] = [];
  let total = 0;

  if (isLocalData()) {
    const data = await searchAnime(q, {
      genre: params.genre,
      tag: params.tag,
      year: params.year ? Number(params.year) : undefined,
      season: params.season,
      status: params.status,
      format: params.format,
      sort: params.sort,
      page,
      limit: PAGE_SIZE,
    });
    results = data.results;
    total = data.total;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const heading = q
    ? `Results for "${q}"`
    : params.genre
      ? `${params.genre} Anime`
      : "Browse Anime";

  return (
    <main className="search-page">
      <div className="container-cmp px-4.5 sm:px-15">
        <h1 className="text-3xl/5 font-bold pb-8">{heading}</h1>

        <p className="text-sm/4.5 text-[var(--app-text-secondary)] pb-4">
          {total > 0
            ? `${total.toLocaleString()} anime found`
            : "No anime found"}
        </p>

        {results.length > 0 && (
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 pb-15 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {results.map((item) => {
              const seriesLink = `/series/${item.id}/${cleanString(item.title)}`;
              const watchLink = watchPath(item.id, 1, item.title);

              return (
                <div key={item.id} className="browse-card">
                  <Link
                    href={seriesLink}
                    prefetch={false}
                    tabIndex={-1}
                    className="relative block"
                  >
                    <div className="browse-card-poster">
                      {item.poster.raw ? (
                        <Image
                          fill
                          sizes="(min-width: 1300px) 11.5vw, (min-width: 980px) 15vw, (min-width: 768px) 20vw, 32vw"
                          src={item.poster.raw}
                          alt={item.title}
                          className="block size-full object-cover object-top"
                        />
                      ) : (
                        <div
                          className="size-full"
                          style={{
                            background: item.poster.color || "transparent",
                          }}
                        />
                      )}
                    </div>
                  </Link>

                  <div className="browse-card-body">
                    <h4 className="browse-card-body-title">
                      <Link
                        href={seriesLink}
                        prefetch={false}
                        tabIndex={-1}
                      >
                        {item.title}
                      </Link>
                    </h4>

                    <div className="meta-tags mt-2 inline-flex text-[var(--meta-color)]">
                      {item.metaTags.map((metaTag, index) => (
                        <span
                          key={index}
                          className={
                            index === 0 ? "" : "rhombus before:bg-[var(--meta-color)]"
                          }
                        >
                          {metaTag}
                        </span>
                      ))}
                    </div>

                    <div className="mt-2 flex items-center gap-1 text-[var(--app-icon-primary)]">
                      <p className="text-sm/4.5 font-medium">
                        {item.averageRating > 0 ? item.averageRating : "-"}
                      </p>
                      <HiStar className="size-4" />
                      {item.totalEpisodes > 0 && (
                        <p className="text-sm/4.5 font-medium text-[var(--meta-color)]">
                          {item.totalEpisodes} eps
                        </p>
                      )}
                    </div>
                  </div>

                  {item.canWatch && (
                    <div className="absolute right-2 top-2 z-10">
                      <Link
                        href={watchLink}
                        prefetch={false}
                        aria-label={`Play ${item.title}`}
                        className="flex size-8 items-center justify-center rounded-full bg-[var(--app-background-crunchyroll-orange)] text-white shadow"
                      >
                        <HiOutlinePlay strokeWidth={2.08} className="size-5" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {results.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-20">
            <HiOutlineMagnifyingGlass className="size-10 text-[var(--app-text-tertiary)]" />
            <p className="text-[var(--app-text-secondary)]">
              Nothing matched your search. Try a different title or genre.
            </p>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pb-15">
            {page > 1 && (
              <Link
                href={buildHref(params, { page: page - 1 })}
                prefetch={false}
                className="outline-xs px-5 py-3"
              >
                Previous
              </Link>
            )}

            <span className="text-sm/4.5 font-medium text-[var(--app-text-secondary)]">
              Page {page} of {totalPages}
            </span>

            {page < totalPages && (
              <Link
                href={buildHref(params, { page: page + 1 })}
                prefetch={false}
                className="outline-xs px-5 py-3"
              >
                Next
              </Link>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
