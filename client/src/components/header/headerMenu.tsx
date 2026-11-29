import {
KeyboardEvent,
MouseEvent,
Dispatch,
SetStateAction,
useState,
FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { triggerCallbackOnClickOrOnKeydown } from "@/lib/utils";

import { HeaderState } from "./types";

import {
HiMiniBars3,
HiMiniChevronDown,
HiOutlineMagnifyingGlass,
} from "react-icons/hi2";
import { FaCaretDown } from "react-icons/fa";

import { NAV_LINKS, GENRES } from "@/data/header";
import "./header-menu.css";

const HeaderMenu: React.FC<{
headerState: HeaderState;
setHeaderState: Dispatch<SetStateAction<HeaderState>>;
}> = ({ headerState, setHeaderState }) => {
const [query, setQuery] = useState("");
const router = useRouter();

function toogleMenu() {
 setHeaderState((prev) => (prev === "close" ? "open" : "close"));
}

function toogleGenresList(e: KeyboardEvent | MouseEvent) {
 triggerCallbackOnClickOrOnKeydown(e, () =>
 setHeaderState((prev) =>
 prev === "genresListExpanded" ? "open" : "genresListExpanded",
 ),
 );
}

function submitSearch(e: FormEvent) {
 e.preventDefault();
 const q = query.trim();

 router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
 setQuery("");
 setHeaderState("close");
}

return (
<div>
<button
data-active={
headerState === "open" || headerState === "genresListExpanded"
}
onClick={toogleMenu}
className="icon-wrapper"
>
<span className="hidden select-none lg:flex">Browse</span>
<HiMiniBars3 className="size-6 lg:hidden" />
<FaCaretDown className="mx-1.5 hidden size-4 lg:flex" />
</button>

<div
data-active={
headerState === "open" || headerState === "genresListExpanded"
}
className="menu-dropdown"
>
<form onSubmit={submitSearch} role="search" className="sm:hidden p-4.5">
<div className="header-search-mobile">
<input
type="search"
value={query}
onChange={(event) => setQuery(event.target.value)}
placeholder="Search anime..."
aria-label="Search anime"
className="header-search-input"
/>
<button
type="submit"
title="Search"
className="header-search-mobile-button"
>
<HiOutlineMagnifyingGlass className="size-5" />
</button>
</div>
</form>

<nav className="menu-dropdown-content">
<section className="menu-section border-b-2 border-[var(--app-border-primary)] lg:border-none">
<small className="small-title">Browse</small>

<ul>
{NAV_LINKS.map((link) => (
<li key={link.title} className="select-none">
{link?.children ? (
<div className="lg:hidden">
<div
data-active={headerState === "genresListExpanded"}
onClick={toogleGenresList}
onKeyDown={toogleGenresList}
tabIndex={0}
role="button"
className="menu-title cursor-pointer"
>
<span>{link.title}</span>

<span className="menu-title-icon">
<HiMiniChevronDown className="size-6" />
</span>
</div>

<ul
data-active={headerState === "genresListExpanded"}
className="hidden data-[active=true]:block data-[active=true]:bg-[var(--app-background-tertiary)]"
>
{link.children.map((child) => (
<li key={child.title}>
<Link
href={child.href}
prefetch={false}
className="submenu-title"
>
<h5>{child.title}</h5>
</Link>
</li>
))}
</ul>
</div>
) : (
<Link
href={link.href}
prefetch={false}
className="menu-title"
>
<span>{link.title}</span>
</Link>
)}
</li>
))}
</ul>
</section>

{/* Genre Menu on Large Screen */}
<section className="menu-section hidden border-l-2 border-[var(--app-border-primary)] lg:block">
<small className="small-title">Genres</small>

<ul className="genres-section">
{GENRES.map((genre) => (
<li key={genre.title}>
<Link
href={genre.href}
prefetch={false}
className="submenu-title app-transition-colors"
>
<h5>{genre.title}</h5>
</Link>
</li>
))}
</ul>
</section>

{/* Hide on Large Screen */}
<section className="menu-section lg:hidden">
<ul>
{GENRES.slice(0, 15).map((genre) => (
<li key={genre.title}>
<Link
href={genre.href}
prefetch={false}
className="submenu-title app-transition-colors"
>
<h5>{genre.title}</h5>
</Link>
</li>
))}
</ul>
</section>
</nav>
</div>
</div>
);
};

export default HeaderMenu;
