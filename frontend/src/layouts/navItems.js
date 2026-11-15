// Sidebar content. roles: who sees the item. Order here = order on screen.
// title / label are i18n keys (see src/i18n/en.json "nav").
const ALL = ["farmer", "officer", "cooperative", "admin"];
const STAFF = ["officer", "admin"];

export const NAV_SECTIONS = [
  { title: "nav.myFarm", items: [
    { to: "/app/home", label: "nav.dashboard", roles: ALL },
    { to: "/app/farms", label: "nav.farms", roles: ALL },
    { to: "/app/advisory", label: "nav.advisory", roles: ALL },
    { to: "/app/crops", label: "nav.crops", roles: ALL },
    { to: "/app/schemes", label: "nav.schemes", roles: ALL },
  ]},
  { title: "nav.weatherProtection", items: [
    { to: "/app/weather", label: "nav.weather", roles: ALL },
    { to: "/app/disease", label: "nav.disease", roles: ALL },
    { to: "/app/wildlife", label: "nav.wildlife", roles: ALL },
  ]},
  { title: "nav.community", items: [
    { to: "/app/forum", label: "nav.forum", roles: ALL },
    { to: "/app/equipment", label: "nav.equipment", roles: ALL },
    { to: "/app/news", label: "nav.news", roles: ALL },
  ]},
  { title: "nav.officer", items: [
    { to: "/app/officer/reviews", label: "nav.reviews", roles: STAFF },
    { to: "/app/officer/schemes", label: "nav.manageSchemes", roles: STAFF },
    { to: "/app/admin/users", label: "nav.users", roles: ["admin"] },
  ]},
];

export const navForRole = (role) =>
  NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role)) })).filter((s) => s.items.length > 0);
