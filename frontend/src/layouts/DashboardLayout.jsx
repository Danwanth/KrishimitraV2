import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Suspense, useState } from "react";
import { LoadingState } from "../components/common/StateViews";
import FarmSwitcher from "../components/common/FarmSwitcher";
import NotificationBell from "../components/common/NotificationBell";
import { useTranslation } from "react-i18next";
import LanguageToggle from "../components/common/LanguageToggle";
import { useAuth } from "../context/AuthContext";
import { districtLabel } from "../lib/constants";
import { navForRole } from "./navItems";

export default function DashboardLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { profile, role, signOut } = useAuth();
  const user = { name: profile?.name || t("layout.defaultName"), region: profile?.district ? districtLabel(profile.district) : profile?.region };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-gray-50">

      {/* Top Header */}
      <header className="h-16 bg-green-800 text-white flex items-center justify-between px-5 lg:px-7">

        {/* Brand */}
        <div className="flex items-center gap-3">

          {/* Mobile menu */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-green-700 transition"
            aria-label={t("layout.toggleMenu")}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              {sidebarOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              )}
            </svg>
          </button>

          {/* brand text is hidden on phones to leave room for the language switch and farm picker */}
          <div className="hidden sm:block">
            <h1 className="text-lg font-semibold tracking-tight">
              KrishiMitra
            </h1>

            <p className="text-xs text-green-300 hidden sm:block">
              {t("layout.tagline")}
            </p>
          </div>

        </div>


        {/* User */}
        <div className="flex items-center gap-2 sm:gap-4">

          <LanguageToggle />
          <FarmSwitcher />
          <NotificationBell />

          <NavLink to="/app/profile" className="text-right hidden sm:block hover:opacity-80">
            <p className="text-sm font-medium">{user.name}</p>
            {user.region && <p className="text-xs text-green-300">{user.region}</p>}
          </NavLink>

          <button
            onClick={handleLogout}
            className="hidden sm:block text-xs font-medium bg-green-700 hover:bg-green-600 px-3 py-2 rounded-lg transition"
          >
            {t("layout.logout")}
          </button>

        </div>

      </header>


      {/* Main Application */}
      <div className="flex min-h-[calc(100vh-4rem)]">

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/30 z-30 lg:hidden km-fade"
            onClick={() => setSidebarOpen(false)}
          />
        )}


        {/* Sidebar */}
        <aside
          className={`
            fixed lg:static
            top-16 lg:top-auto
            left-0
            z-40
            h-[calc(100vh-4rem)] lg:h-auto
            w-64
            bg-white
            border-r border-gray-200
            flex flex-col
            transition-transform duration-200 ease-out
            ${
              sidebarOpen
                ? "translate-x-0"
                : "-translate-x-full lg:translate-x-0"
            }
          `}
        >

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 overflow-y-auto">

            {navForRole(role).map((section) => (
              <div key={section.title} className="mb-5">
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  {t(section.title)}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                          isActive
                            ? "bg-green-50 text-green-800 border-l-4 border-green-700"
                            : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                        }`
                      }
                    >
                      {t(item.label)}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}

          </nav>


          {/* Sidebar Bottom */}
          <div className="border-t border-gray-100 p-4 space-y-3">

            {/* phones: profile and log out live here because the header has no room */}
            <div className="sm:hidden flex items-center justify-between gap-2">
              <NavLink to="/app/profile" onClick={() => setSidebarOpen(false)} className="min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{user.name}</p>
                {user.region && <p className="text-xs text-gray-500 truncate">{user.region}</p>}
              </NavLink>
              <button onClick={handleLogout} className="shrink-0 text-xs font-medium bg-green-700 hover:bg-green-600 text-white px-3 py-2 rounded-lg">
                {t("layout.logout")}
              </button>
            </div>

            <div className="bg-gray-50 rounded-lg px-3 py-3">

              <p className="text-xs font-medium text-gray-700">
                KrishiMitra
              </p>

              <p className="text-[11px] text-gray-400 mt-0.5">
                {t("layout.tagline")}
              </p>

            </div>

          </div>

        </aside>


        {/* Main Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">

          <div className="w-full px-5 sm:px-7 lg:px-10 py-7">
            <Suspense fallback={<LoadingState label={t("common.loadingPage")} />}>
              {/* keyed by path so each page plays its entrance once */}
              <div key={pathname} className="km-page">
                <Outlet />
              </div>
            </Suspense>
          </div>

        </main>

      </div>

    </div>
  );
}