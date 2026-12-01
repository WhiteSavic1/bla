import { AppProvider } from "@/context/AppContext";
import { AppShell } from "@/components/AppShell";

export default function CatchAllPage() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
