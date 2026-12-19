import { createBrowserRouter, Navigate } from "react-router";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Landing } from "./pages/Landing";
import { SignIn } from "../Auth/SignIn";
import { SignUp } from "../Auth/SignUp";
import { Dashboard } from "./pages/Dashboard";
import { Analytics } from "./pages/Analytics";
import { Upload } from "./pages/Upload";
import { Results } from "./pages/Results";
import { ClaimDetail } from "./pages/ClaimDetail";
import { Export } from "./pages/Export";
import { History } from "./pages/History";
import { Settings } from "./pages/Settings";
import { AppLayout } from "./components/AppLayout";

function ProtectedApp() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (session === undefined) {
    return null;
  }

  return session ? <AppLayout /> : <Navigate to="/signin" replace />;
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <Landing />
  },
  {
    path: "/signin",
    element: <SignIn />
  },
  {
    path: "/signup",
    element: <SignUp />
  },
  {
    path: "/app",
    element: <ProtectedApp />,
    children: [
      {
        index: true,
        element: <Dashboard />
      },
      {
        path: "upload",
        element: <Upload />
      },
      {
        path: "analytics",
        element: <Analytics />
      },
      {
        path: "results/:id",
        element: <Results />
      },
      {
        path: "claim/:id",
        element: <ClaimDetail />
      },
      {
        path: "export/:id",
        element: <Export />
      },
      {
        path: "history",
        element: <History />
      },
      {
        path: "settings",
        element: <Settings />
      }
    ]
  },
  {
    path: "*",
    element: <Landing />
  }
]);
export {
  router
};
