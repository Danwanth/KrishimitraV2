import { createContext, useContext, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listFarms } from "../api";
import { useAuth } from "./AuthContext";

const FarmContext = createContext(null);
const STORAGE_KEY = "krishimitra_selected_farm";

// farms: the user's farms. farm: the selected farm object or null. selectFarm(id) changes it.
export function FarmProvider({ children }) {
  const { session } = useAuth();
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(STORAGE_KEY));
  const query = useQuery({ queryKey: ["farms"], queryFn: listFarms, enabled: !!session });
  const farms = useMemo(() => query.data?.farms || [], [query.data]);

  const farm = farms.find((f) => f.id === selectedId) || farms[0] || null;   // default: first farm
  const selectFarm = (id) => {
    setSelectedId(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const value = {
    farms,
    farm,
    selectFarm,
    loading: query.isLoading,
    error: query.error,
  };
  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useFarm() {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error("useFarm must be used inside <FarmProvider>");
  return ctx;
}
