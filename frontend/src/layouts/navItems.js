// Sidebar content. roles: who sees the item. Order here = order on screen.
const ALL = ["farmer", "officer", "cooperative", "admin"];
const STAFF = ["officer", "admin"];

export const NAV_SECTIONS = [
  { title: "My Farm", items: [
    { to: "/app/home", label: "Dashboard", roles: ALL },
    { to: "/app/farms", label: "My Farms", roles: ALL },
    { to: "/app/advisory", label: "Farm Advisory", roles: ALL },
    { to: "/app/crops", label: "Crop Recommendation", roles: ALL },
    { to: "/app/schemes", label: "Government Schemes", roles: ALL },
  ]},
  { title: "Weather and Protection", items: [
    { to: "/app/weather", label: "Weather and Risk", roles: ALL },
    { to: "/app/disease", label: "Disease Detection", roles: ALL },
    { to: "/app/wildlife", label: "Wildlife Alerts", roles: ALL },
  ]},
  { title: "Community", items: [
    { to: "/app/forum", label: "Community Forum", roles: ALL },
    { to: "/app/equipment", label: "Equipment Rental", roles: ALL },
    { to: "/app/news", label: "News", roles: ALL },
  ]},
  { title: "Officer", items: [
    { to: "/app/officer/reviews", label: "Review Queue", roles: STAFF },
    { to: "/app/officer/schemes", label: "Manage Schemes", roles: STAFF },
    { to: "/app/admin/users", label: "Users and Roles", roles: ["admin"] },
  ]},
];

export const navForRole = (role) =>
  NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role)) })).filter((s) => s.items.length > 0);
