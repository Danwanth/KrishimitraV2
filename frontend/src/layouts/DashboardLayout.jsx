import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";

const NAV_ITEMS = [
  {
    to: "/app/crops",
    label: "Crop Recommendation",
  },
  {
    to: "/app/disease",
    label: "Disease Prediction",
  },
  {
    to: "/app/schemes",
    label: "Government Schemes",
  },
  {
    to: "/app/weather",
    label: "Rainfall / Weather",
  },
  {
    to: "/app/wildlife",
    label: "Animal Detection",
  },
];

export default function DashboardLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const stored = localStorage.getItem("krishimitra_user");
  const user = stored ? JSON.parse(stored) : { name: "Farmer" };

  const handleLogout = () => {
    localStorage.removeItem("krishimitra_user");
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
            aria-label="Toggle menu"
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

          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              KrishiMitra
            </h1>

            <p className="text-xs text-green-300 hidden sm:block">
              Plantation Intelligence Platform
            </p>
          </div>

        </div>


        {/* User */}
        <div className="flex items-center gap-4">

          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium">
              {user.name}
            </p>

            {user.region && (
              <p className="text-xs text-green-300">
                {user.region}
              </p>
            )}
          </div>

          <button
            onClick={handleLogout}
            className="text-xs font-medium bg-green-700 hover:bg-green-600 px-3 py-2 rounded-lg transition"
          >
            Log out
          </button>

        </div>

      </header>


      {/* Main Application */}
      <div className="flex min-h-[calc(100vh-4rem)]">

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/30 z-30 lg:hidden"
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
            transition-transform duration-200
            ${
              sidebarOpen
                ? "translate-x-0"
                : "-translate-x-full lg:translate-x-0"
            }
          `}
        >

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6">

            <p className="px-3 mb-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Modules
            </p>

            <div className="space-y-1">

              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `
                    flex items-center
                    px-3 py-3
                    rounded-lg
                    text-sm
                    font-medium
                    transition-all
                    ${
                      isActive
                        ? "bg-green-50 text-green-800 border-l-4 border-green-700"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }
                    `
                  }
                >
                  {item.label}
                </NavLink>
              ))}

            </div>

          </nav>


          {/* Sidebar Bottom */}
          <div className="border-t border-gray-100 p-4">

            <div className="bg-gray-50 rounded-lg px-3 py-3">

              <p className="text-xs font-medium text-gray-700">
                KrishiMitra
              </p>

              <p className="text-[11px] text-gray-400 mt-0.5">
                Plantation Intelligence Platform
              </p>

            </div>

          </div>

        </aside>


        {/* Main Content */}
        <main className="flex-1 min-w-0 overflow-y-auto">

          <div className="w-full px-5 sm:px-7 lg:px-10 py-7">
            <Outlet />
          </div>

        </main>

      </div>

    </div>
  );
}