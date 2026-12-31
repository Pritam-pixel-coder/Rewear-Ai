"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Menu, X, Settings } from "lucide-react";
import { routes } from "./routes";

const shortNames: Record<string, string> = {
  dashboard: "Home",
  wardrobe: "Wardrobe",
  stylist: "Stylist",
  studio: "Studio",
  shopping: "Advisor",
  revival: "Revival",
  calendar: "Calendar",
  analytics: "Analytics",
};

function Brand() {
  return (
    <Link className="brand" href="/">
      <svg
        width="32"
        height="32"
        viewBox="0 0 44 44"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden
      >
        <path d="M16 11a6 6 0 1 1 9 5q-3 2-3 5L3 32q-3 3 1 3h35q4 0 1-3L22 21" />
        <path
          d="M22 21q0-11 14-12-2 11-14 12Zm0 0Q17 13 7 16q5 9 15 5Z"
          fill="#a8b5a2"
        />
      </svg>
      ReWear<span>AI</span>
    </Link>
  );
}

export default function Sidebar() {
  const path = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  const primaryRoutes = routes.slice(0, 8);

  return (
    <>
      <div className="topbar-wrap">
        <header className="topbar">
          <Brand />
          <nav className="topbar-nav" aria-label="Main">
            {primaryRoutes.map(({ slug, name }, i) => (
              <Link
                key={slug}
                href={"/" + slug}
                aria-current={
                  path === "/" + slug || (!i && path === "/")
                    ? "page"
                    : undefined
                }
              >
                {shortNames[slug] ?? name}
              </Link>
            ))}
          </nav>
          <div className="topbar-actions">
            <Link
              href="/settings"
              className="topbar-icon"
              aria-label="Settings"
              aria-current={path === "/settings" ? "page" : undefined}
            >
              <Settings size={17} />
            </Link>
            <Link href="/login" className="topbar-profile" aria-label="My account">
              <span>RW</span>
              <strong>Account</strong>
            </Link>
            <button
              type="button"
              className="topbar-menu"
              aria-label="Open navigation"
              onClick={() => ref.current?.showModal()}
            >
              <Menu size={20} />
            </button>
          </div>
        </header>
      </div>

      <dialog className="drawer" ref={ref}>
        <button
          type="button"
          className="drawer-close"
          aria-label="Close navigation"
          onClick={close}
        >
          <X size={20} />
        </button>
        <div
          className="rail"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
        >
          <Brand />
          <nav aria-label="Mobile navigation">
            {routes.slice(0, 9).map(({ slug, name, icon: Icon }, i) => (
              <div key={slug}>
                {[2, 6, 8].includes(i) && <hr />}
                <Link
                  href={"/" + slug}
                  aria-current={
                    path === "/" + slug || (!i && path === "/")
                      ? "page"
                      : undefined
                  }
                >
                  <Icon size={19} />
                  {name}
                </Link>
              </div>
            ))}
          </nav>
          <Link href="/login" className="profile">
            <span>RW</span>
            <div>
              My account<small>Profile & sign-in</small>
            </div>
          </Link>
        </div>
      </dialog>
    </>
  );
}
