import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/app/shell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, RequireAuth } from "@/lib/auth";
import Landing from "@/pages/Landing";
import HirePage from "@/pages/Hire";
import VillagePage from "@/pages/Village";
import CommunityPage from "@/pages/Community";
import MatchesPage from "@/pages/Matches";
import MePage from "@/pages/Me";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TooltipProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/start" element={<HirePage />} />
            <Route element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route path="/home" element={<VillagePage />} />
              <Route path="/community" element={<CommunityPage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route path="/me" element={<MePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </TooltipProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
