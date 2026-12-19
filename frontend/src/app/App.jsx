import { RouterProvider } from "react-router";
import { router } from "./routes";
function App() {
  return <div className="min-h-screen w-full bg-background text-foreground">
      <RouterProvider router={router} />
    </div>;
}
export {
  App as default
};
