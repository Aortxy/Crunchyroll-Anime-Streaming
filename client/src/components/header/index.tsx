"use client";

import { useState, KeyboardEvent, MouseEvent, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import useBodyOverflow from "@/hooks/useBodyOverflow";
import { triggerCallbackOnClickOrOnKeydown } from "@/lib/utils";

import HeaderMenu from "./headerMenu";

import { HeaderState } from "./types";

import { HiSearch, HiOutlineUser, HiOutlineBookmark } from "react-icons/hi";

import { HeaderLogoMobileOnly, HeaderLogoLarge } from "@/assets/headerLogo";
import "./index.css";

const Header = () => {
const [headerState, setHeaderState] = useState<HeaderState>("close");
const [query, setQuery] = useState("");
const router = useRouter();

useBodyOverflow(headerState !== "close");

function closeHeader(e: KeyboardEvent | MouseEvent) {
 triggerCallbackOnClickOrOnKeydown(e, () => setHeaderState("close"));
}

function submitSearch(e: FormEvent, closeMenu = false) {
 e.preventDefault();
 const q = query.trim();

 router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
 setQuery("");

 if (closeMenu) setHeaderState("close");
 (document.activeElement as HTMLElement | null)?.blur?.();
}

return (
<header>
<div className="container-cmp header-container has-no-gutters">
<div title="Company Logo" className="header-logo">
<Link href="/" prefetch={false} className="block size-full px-4.5">
<HeaderLogoMobileOnly className="sm:hidden" />
<HeaderLogoLarge className="hidden sm:block" />
</Link>
</div>

<div title="Menu" className="header-menu">
<HeaderMenu
headerState={headerState}
setHeaderState={setHeaderState}
/>
</div>

<div className="header-actions">
<ul className="flex">
<li>
<form
onSubmit={(e) => submitSearch(e)}
role="search"
className="hidden sm:flex"
>
<input
type="search"
value={query}
onChange={(event) => setQuery(event.target.value)}
placeholder="Search anime..."
aria-label="Search anime"
className="header-search-input"
/>
<button type="submit" title="Search" className="icon-wrapper">
<HiSearch className="size-6" />
</button>
</form>
</li>

<li>
<button
title="Search"
className="icon-wrapper sm:hidden"
onClick={() => setHeaderState("open")}
>
<HiSearch className="size-6" />
</button>
</li>

<li>
<button title="Watchlist" className="icon-wrapper">
<HiOutlineBookmark className="size-6" />
</button>
</li>

<li>
<button title="Account Menu" className="icon-wrapper">
<HiOutlineUser className="size-6" />
</button>
</li>
</ul>
</div>
</div>

<div
tabIndex={0}
role="button"
data-active={
headerState === "open" || headerState === "genresListExpanded"
}
className="app-overlay"
onClick={closeHeader}
onKeyDown={closeHeader}
aria-label="Close Menu"
/>
</header>
);
};

export default Header;
