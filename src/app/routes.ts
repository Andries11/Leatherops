import { createBrowserRouter } from "react-router";
import { MainLayout } from "./components/layouts/MainLayout";
import { Dashboard } from "./pages/Dashboard";
import { ProductionBoard } from "./pages/ProductionBoard";
import { Orders } from "./pages/Orders";
import { Clients } from "./pages/Clients";
import { Inventory } from "./pages/Inventory";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { UIShowcase } from "./pages/UIShowcase";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: MainLayout,
    children: [
      { index: true, Component: Dashboard },
      { path: "board", Component: ProductionBoard },
      { path: "orders", Component: Orders },
      { path: "clients", Component: Clients },
      { path: "inventory", Component: Inventory },
      { path: "reports", Component: Reports },
      { path: "settings", Component: Settings },
      { path: "ui-showcase", Component: UIShowcase },
    ],
  },
]);